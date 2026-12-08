package expo.modules.suiwidgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar

class WidgetRefreshReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pendingResult = goAsync()
    Thread {
      try {
        WidgetActions.refreshAllWidgets(context)
        scheduleMidnight(context)
      } catch (_: Exception) {
      } finally {
        pendingResult.finish()
      }
    }.start()
  }

  companion object {
    const val ACTION_MIDNIGHT_REFRESH = "expo.modules.suiwidgets.ACTION_MIDNIGHT_REFRESH"
    private const val REQUEST_CODE = 8100

    fun scheduleMidnight(context: Context) {
      val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      val next = Calendar.getInstance().apply {
        add(Calendar.DATE, 1)
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 1)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      try {
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.timeInMillis, pendingIntent(context))
      } catch (_: Exception) {
      }
    }

    private fun pendingIntent(context: Context): PendingIntent {
      val intent = Intent(context, WidgetRefreshReceiver::class.java).apply { action = ACTION_MIDNIGHT_REFRESH }
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or
        (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
      return PendingIntent.getBroadcast(context, REQUEST_CODE, intent, flags)
    }
  }
}
