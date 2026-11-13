package expo.modules.suicapture

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject

object CaptureFilter {
  private val amountRegex = Regex("(?i)(rs\\.?|inr|₹)\\s?[\\d,]+(\\.\\d{1,2})?")
  private val bareAmountRegex = Regex("(?i)debited\\s+(by|for)\\s+[\\d,]+(\\.\\d{1,2})?")
  private val txnKeywordRegex = Regex(
    "(?i)(spent|debited|charged|purchase|txn|transaction|used|paid|payment|refund|credited|sent|withdrawn|withdrawal|wdl|transferred|trf)"
  )
  private val blocklistRegex = Regex("(?i)(otp|one time password|verification code)")
  private val plainNumberSender = Regex("^\\+?\\d{5,}$")

  private val seen = HashMap<Int, Long>()
  private const val DEDUPE_WINDOW_MS = 2 * 60 * 1000L

  @Synchronized
  fun passes(body: String, sender: String?, isSms: Boolean): Boolean {
    if (body.isBlank()) return false
    if (!amountRegex.containsMatchIn(body) && !bareAmountRegex.containsMatchIn(body)) return false
    if (!txnKeywordRegex.containsMatchIn(body)) return false
    if (blocklistRegex.containsMatchIn(body)) return false
    if (isSms && sender != null && plainNumberSender.matches(sender.trim())) return false

    val now = System.currentTimeMillis()
    val key = body.trim().hashCode()
    seen.entries.removeIf { now - it.value > DEDUPE_WINDOW_MS }
    if (seen.containsKey(key)) return false
    seen[key] = now
    return true
  }
}

object CaptureQueue {
  private const val PREFS = "sui_capture"
  private const val KEY_QUEUE = "queue"
  private const val KEY_NOTIFY = "notifyEnabled"
  private const val KEY_SMS_ENABLED = "smsEnabled"
  private const val KEY_NOTIF_ENABLED = "notificationEnabled"
  private const val CAP = 500

  private val SMS_PACKAGES = setOf(
    "com.google.android.apps.messaging",
    "com.samsung.android.messaging",
    "com.android.mms",
    "com.truecaller"
  )

  fun prefs(context: Context) =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun isNotifyEnabled(context: Context): Boolean =
    prefs(context).getBoolean(KEY_NOTIFY, true)

  fun setNotifyEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_NOTIFY, enabled).apply()
  }

  fun isSourceEnabled(context: Context, source: String): Boolean =
    when (source) {
      "sms" -> prefs(context).getBoolean(KEY_SMS_ENABLED, false)
      "notification" -> prefs(context).getBoolean(KEY_NOTIF_ENABLED, false)
      else -> false
    }

  fun setSourceEnabled(context: Context, source: String, enabled: Boolean) {
    val key = when (source) {
      "sms" -> KEY_SMS_ENABLED
      "notification" -> KEY_NOTIF_ENABLED
      else -> return
    }
    prefs(context).edit().putBoolean(key, enabled).apply()
  }

  fun isSmsApp(context: Context, packageName: String): Boolean =
    packageName in SMS_PACKAGES && isSourceEnabled(context, "sms")

  @Synchronized
  fun enqueue(
    context: Context,
    source: String,
    sender: String?,
    packageName: String?,
    body: String
  ) {
    val arr = JSONArray(prefs(context).getString(KEY_QUEUE, "[]") ?: "[]")
    val obj = JSONObject().apply {
      put("id", java.util.UUID.randomUUID().toString())
      put("source", source)
      put("sender", sender ?: "")
      if (packageName != null) put("packageName", packageName)
      put("body", body)
      put("timestamp", System.currentTimeMillis())
    }
    arr.put(obj)
    while (arr.length() > CAP) arr.remove(0)
    prefs(context).edit().putString(KEY_QUEUE, arr.toString()).apply()

    if (isNotifyEnabled(context)) {
      postNotification(context, body)
    }
  }

  @Synchronized
  fun drain(context: Context): JSONArray {
    val p = prefs(context)
    val arr = JSONArray(p.getString(KEY_QUEUE, "[]") ?: "[]")
    p.edit().putString(KEY_QUEUE, "[]").apply()
    return arr
  }

  private fun postNotification(context: Context, body: String) {
    try {
      if (Build.VERSION.SDK_INT >= 33 &&
        context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
          PackageManager.PERMISSION_GRANTED
      ) {
        return
      }
      if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return

      val channelId = "captures"
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= 26) {
        nm.createNotificationChannel(
          NotificationChannel(channelId, "Captures", NotificationManager.IMPORTANCE_DEFAULT)
        )
      }

      val amountMatch = Regex("(?i)(rs\\.?|inr|₹)\\s?([\\d,]+(\\.\\d{1,2})?)").find(body)
      val text = if (amountMatch != null) {
        "₹${amountMatch.groupValues[2]} — tap to review"
      } else {
        "Tap to review"
      }

      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?.apply {
          putExtra("sui_capture_action", "open_captures")
          addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or
        (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
      val pi = launch?.let { PendingIntent.getActivity(context, 2001, it, flags) }

      val notification = NotificationCompat.Builder(context, channelId)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle("New transaction detected")
        .setContentText(text)
        .setAutoCancel(true)
        .apply { if (pi != null) setContentIntent(pi) }
        .build()
      nm.notify(System.currentTimeMillis().toInt() % 100000, notification)
    } catch (_: Exception) {
      // Never crash background capture on notification failure
    }
  }
}
