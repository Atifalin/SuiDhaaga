package expo.modules.suireminders

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

object ReminderNotifications {
  const val ACTION_SNOOZE = "expo.modules.suireminders.ACTION_SNOOZE"

  fun post(context: Context, job: ReminderJob, content: ReminderContent, snoozeMinutes: Int) {
    try {
      if (Build.VERSION.SDK_INT >= 33 &&
        context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
      ) return
      if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return

      val channelId = channelId(content.tone, content.vibrate)
      ensureChannel(context, channelId, content.tone, content.vibrate)

      val notificationId = 20_000 + (job.key.hashCode() and 0x7fffffff) % 100_000
      val builder = NotificationCompat.Builder(context, channelId)
        .setSmallIcon(R.drawable.ic_sui_notification)
        .setContentTitle(content.title)
        .setContentText(content.body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(content.body))
        .setAutoCancel(true)
        .setContentIntent(launchPendingIntent(context, content.launchAction, notificationId))

      if (content.showQuickActions) {
        builder.addAction(
          0,
          "+ Card",
          launchPendingIntent(context, "add_card", notificationId + 1)
        )
        builder.addAction(
          0,
          "+ Cash",
          launchPendingIntent(context, "add_cash", notificationId + 2)
        )
      }
      builder.addAction(
        0,
        "Snooze",
        snoozePendingIntent(context, job, notificationId + 3)
      )

      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      manager?.notify(notificationId, builder.build())
    } catch (_: Exception) {
      // Notification failures must never crash background work.
    }
  }

  fun cancel(context: Context, notificationIdSeed: String) {
    val notificationId = 20_000 + (notificationIdSeed.hashCode() and 0x7fffffff) % 100_000
    try {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      manager?.cancel(notificationId)
    } catch (_: Exception) {
    }
  }

  fun launchPendingIntent(context: Context, launchAction: String, requestCode: Int): PendingIntent {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
    intent.putExtra("sui_launch_action", launchAction)
    intent.data = Uri.parse("suidhaaga://reminder/$launchAction")
    intent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(context, requestCode, intent, pendingFlags())
  }

  private fun snoozePendingIntent(context: Context, job: ReminderJob, requestCode: Int): PendingIntent {
    val intent = Intent(context, ReminderReceiver::class.java).apply {
      action = ACTION_SNOOZE
      data = Uri.parse("sui-reminders://snooze/${job.key}")
      putExtra(ReminderScheduler.EXTRA_KEY, job.key)
      putExtra(ReminderScheduler.EXTRA_TYPE, job.type)
      putExtra(ReminderScheduler.EXTRA_REF_ID, job.refId ?: "")
      putExtra(ReminderScheduler.EXTRA_ONE_SHOT, job.oneShot)
    }
    return PendingIntent.getBroadcast(context, requestCode, intent, pendingFlags())
  }

  private fun channelId(tone: String, vibrate: Boolean): String =
    "sui_reminders_${validTone(tone)}_${if (vibrate) "v" else "quiet"}_v1"

  private fun ensureChannel(context: Context, channelId: String, tone: String, vibrate: Boolean) {
    if (Build.VERSION.SDK_INT < 26) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val sound = Uri.parse("android.resource://${context.packageName}/raw/${validTone(tone)}")
    val attrs = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    val channel = NotificationChannel(channelId, "SuiDhaaga reminders", NotificationManager.IMPORTANCE_HIGH)
    channel.setSound(sound, attrs)
    channel.enableVibration(vibrate)
    if (vibrate) channel.vibrationPattern = longArrayOf(0, 180, 120, 180)
    manager.createNotificationChannel(channel)
  }

  private fun pendingFlags(): Int = PendingIntent.FLAG_UPDATE_CURRENT or
    (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
}
