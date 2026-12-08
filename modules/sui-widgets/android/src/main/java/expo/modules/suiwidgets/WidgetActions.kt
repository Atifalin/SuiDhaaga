package expo.modules.suiwidgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build

object WidgetActions {
  const val EXTRA_LAUNCH_ACTION = "sui_launch_action"

  const val ACTION_ADD_CARD = "add_card"
  const val ACTION_ADD_CASH = "add_cash"
  const val ACTION_WITHDRAW = "withdraw"
  const val ACTION_OPEN_HOME = "open_home"
  const val ACTION_OPEN_CASH = "open_cash"
  const val ACTION_OPEN_DASHBOARD = "open_dashboard"
  const val ACTION_OPEN_BILLS = "open_bills"

  fun launchPendingIntent(context: Context, action: String, requestCode: Int): PendingIntent {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
    intent.putExtra(EXTRA_LAUNCH_ACTION, action)
    intent.data = Uri.parse("suidhaaga://widget/$action")
    intent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)

    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
      (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
    return PendingIntent.getActivity(context, requestCode, intent, flags)
  }

  fun refreshAllWidgets(context: Context) {
    val providers = listOf(
      QuickAddWidgetProvider::class.java,
      QuickActionsWidgetProvider::class.java,
      CashWidgetProvider::class.java,
      OverviewWidgetProvider::class.java,
      DashboardWidgetProvider::class.java,
    )
    val manager = AppWidgetManager.getInstance(context)
    for (provider in providers) {
      try {
        val ids = manager.getAppWidgetIds(ComponentName(context, provider))
        if (ids.isNotEmpty()) {
          val intent = Intent(context, provider).apply {
            this.action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
          }
          context.sendBroadcast(intent)
        }
      } catch (_: Exception) {
        // Widgets are best-effort and must never affect app writes.
      }
    }
  }
}
