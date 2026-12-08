package expo.modules.suicapture

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import android.provider.Telephony
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File
import java.lang.ref.WeakReference

class SuiCaptureModule : Module() {
  companion object {
    private var instanceRef: WeakReference<SuiCaptureModule>? = null

    fun notifyCaptureQueued() {
      instanceRef?.get()?.sendEvent("onCaptureQueued", emptyMap<String, Any>())
    }
  }

  private var initialShare: Map<String, Any>? = null
  private var launchAction: String? = null

  private val context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("SuiCapture")

    Events("onShare", "onCaptureQueued", "onLaunchAction")

    OnCreate {
      instanceRef = WeakReference(this@SuiCaptureModule)
      appContext.currentActivity?.intent?.let { handleIntent(it) }
    }

    OnNewIntent { intent ->
      handleIntent(intent)
    }

    AsyncFunction("readSmsInbox") { sinceMs: Double, limit: Int ->
      val result = mutableListOf<Map<String, Any>>()
      val projection = arrayOf("_id", "address", "body", "date")
      val selection = "date > ?"
      val args = arrayOf(sinceMs.toLong().toString())
      val cursor = context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        projection,
        selection,
        args,
        "date DESC"
      )
      cursor?.use {
        val idIdx = it.getColumnIndexOrThrow("_id")
        val addrIdx = it.getColumnIndexOrThrow("address")
        val bodyIdx = it.getColumnIndexOrThrow("body")
        val dateIdx = it.getColumnIndexOrThrow("date")
        while (it.moveToNext() && result.size < limit) {
          result.add(
            mapOf(
              "id" to it.getLong(idIdx).toString(),
              "source" to "sms",
              "sender" to (it.getString(addrIdx) ?: ""),
              "body" to (it.getString(bodyIdx) ?: ""),
              "timestamp" to it.getLong(dateIdx).toDouble()
            )
          )
        }
      }
      result
    }

    AsyncFunction("drainPendingQueue") {
      val arr = CaptureQueue.drain(context)
      val result = mutableListOf<Map<String, Any>>()
      for (i in 0 until arr.length()) {
        val obj = arr.getJSONObject(i)
        val map = mutableMapOf<String, Any>(
          "id" to obj.optString("id"),
          "source" to obj.optString("source", "notification"),
          "sender" to obj.optString("sender"),
          "body" to obj.optString("body"),
          "timestamp" to obj.optDouble("timestamp")
        )
        if (obj.has("packageName")) map["packageName"] = obj.optString("packageName")
        result.add(map)
      }
      result
    }

    Function("isNotificationAccessGranted") {
      val flat = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: return@Function false
      flat.split(':').any { it.contains(context.packageName) }
    }

    Function("openNotificationAccessSettings") {
      val intent = Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    Function("openAppDetailsSettings") {
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.parse("package:${context.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    Function("setNotifyEnabled") { enabled: Boolean ->
      CaptureQueue.setNotifyEnabled(context, enabled)
    }

    Function("setSourceEnabled") { source: String, enabled: Boolean ->
      CaptureQueue.setSourceEnabled(context, source, enabled)
    }

    Function("isIgnoringBatteryOptimizations") {
      val pm = context.getSystemService(android.content.Context.POWER_SERVICE) as? PowerManager
        ?: return@Function false
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    Function("requestIgnoreBatteryOptimizations") {
      try {
        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
          data = Uri.parse("package:${context.packageName}")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      } catch (e: Exception) {
        try {
          val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(fallback)
        } catch (ignored: Exception) {
          // no settings screen available
        }
      }
    }

    AsyncFunction("recognizeText") { uri: String ->
      val image = InputImage.fromFilePath(context, Uri.parse(uri))
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      val result = Tasks.await(recognizer.process(image))
      mapOf("text" to result.text)
    }

    Function("getInitialShare") {
      val share = initialShare
      initialShare = null
      share
    }

    Function("getLaunchAction") {
      val action = launchAction
      launchAction = null
      action
    }
  }

  private fun handleIntent(intent: Intent) {
    try {
      val widgetAction = intent.getStringExtra("sui_launch_action")
      if (!widgetAction.isNullOrBlank()) {
        launchAction = widgetAction
        sendEvent("onLaunchAction", mapOf("action" to widgetAction))
      }
      if (intent.getStringExtra("sui_capture_action") == "open_captures") {
        launchAction = "open_captures"
        sendEvent("onLaunchAction", mapOf("action" to "open_captures"))
      }
      if (intent.action == Intent.ACTION_SEND) {
        val type = intent.type ?: return
        if (!type.startsWith("image/")) return
        @Suppress("DEPRECATION")
        val streamUri = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM) ?: return
        val copied = copyToCache(streamUri, type) ?: return
        val share = mapOf("uri" to Uri.fromFile(copied).toString(), "mimeType" to type)
        initialShare = share
        sendEvent("onShare", share)
      }
    } catch (_: Exception) {
      // Never crash on malformed intents
    }
  }

  private fun copyToCache(uri: Uri, mimeType: String): File? {
    return try {
      val ext = when {
        mimeType.endsWith("png") -> "png"
        mimeType.endsWith("webp") -> "webp"
        else -> "jpg"
      }
      val dir = File(context.cacheDir, "shared").apply { mkdirs() }
      val dest = File(dir, "share_${System.currentTimeMillis()}.$ext")
      context.contentResolver.openInputStream(uri)?.use { input ->
        dest.outputStream().use { output -> input.copyTo(output) }
      } ?: return null
      dest
    } catch (_: Exception) {
      null
    }
  }
}
