package expo.modules.suicapture

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class CaptureNotificationListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification) {
    try {
      if (sbn.packageName == packageName) return
      if (sbn.isOngoing) return
      if (!CaptureQueue.isSourceEnabled(this, "notification")) return
      if (CaptureQueue.isSmsApp(this, sbn.packageName)) return

      val extras = sbn.notification?.extras ?: return
      val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
      val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: ""
      val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString() ?: ""
      val body = listOf(title, if (bigText.length > text.length) bigText else text)
        .filter { it.isNotBlank() }
        .joinToString(" ")
      if (!CaptureFilter.passes(body, null, isSms = false)) return
      CaptureQueue.enqueue(this, "notification", title, sbn.packageName, body)
      SuiCaptureModule.notifyCaptureQueued()
    } catch (_: Exception) {
      // Never crash the listener
    }
  }
}
