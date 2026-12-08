package expo.modules.suiwidgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.widget.RemoteViews

abstract class SuiWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    val pendingResult = goAsync()
    Thread {
      try {
        for (widgetId in appWidgetIds) {
          appWidgetManager.updateAppWidget(widgetId, buildRemoteViews(context, widgetId))
        }
      } catch (_: Exception) {
        // Widget updates are best-effort.
      } finally {
        pendingResult.finish()
      }
    }.start()
  }


  override fun onEnabled(context: Context) {
    super.onEnabled(context)
    WidgetRefreshReceiver.scheduleMidnight(context)
  }

  abstract fun buildRemoteViews(context: Context, widgetId: Int): RemoteViews
}
