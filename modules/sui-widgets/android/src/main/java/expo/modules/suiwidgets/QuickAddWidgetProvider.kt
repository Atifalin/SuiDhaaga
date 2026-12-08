package expo.modules.suiwidgets

import android.content.Context
import android.widget.RemoteViews

class QuickAddWidgetProvider : SuiWidgetProvider() {
  override fun buildRemoteViews(context: Context, widgetId: Int): RemoteViews {
    return RemoteViews(context.packageName, R.layout.widget_quick_add).apply {
      setOnClickPendingIntent(
        R.id.btn_card,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_ADD_CARD, 1000 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.btn_cash,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_ADD_CASH, 1100 + widgetId)
      )
    }
  }
}
