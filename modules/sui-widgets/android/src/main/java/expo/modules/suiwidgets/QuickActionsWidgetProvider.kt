package expo.modules.suiwidgets

import android.content.Context
import android.widget.RemoteViews

class QuickActionsWidgetProvider : SuiWidgetProvider() {
  override fun buildRemoteViews(context: Context, widgetId: Int): RemoteViews {
    return RemoteViews(context.packageName, R.layout.widget_quick_actions).apply {
      setOnClickPendingIntent(
        R.id.btn_card,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_ADD_CARD, 1200 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.btn_cash,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_ADD_CASH, 1300 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.btn_withdraw,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_WITHDRAW, 1400 + widgetId)
      )
    }
  }
}
