package expo.modules.suicapture

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    if (!CaptureQueue.isSourceEnabled(context, "sms")) return
    try {
      val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
      if (messages.isEmpty()) return
      // Concatenate multipart PDUs from the same sender
      val sender = messages[0].originatingAddress ?: return
      val body = messages.joinToString("") { it.messageBody ?: "" }
      if (!CaptureFilter.passes(body, sender, isSms = true)) return
      CaptureQueue.enqueue(context, "sms", sender, null, body)
      SuiCaptureModule.notifyCaptureQueued()
    } catch (_: Exception) {
      // Ignore malformed broadcasts
    }
  }
}
