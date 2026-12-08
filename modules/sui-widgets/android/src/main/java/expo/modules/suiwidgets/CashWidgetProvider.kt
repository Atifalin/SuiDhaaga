package expo.modules.suiwidgets

import android.content.Context
import android.widget.RemoteViews

class CashWidgetProvider : SuiWidgetProvider() {
  override fun buildRemoteViews(context: Context, widgetId: Int): RemoteViews {
    val data = WidgetData.load(context)
    return RemoteViews(context.packageName, R.layout.widget_cash).apply {
      setTextViewText(R.id.cash_amount, data.money(data.cashOnHand))
      setOnClickPendingIntent(
        R.id.cash_open,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_CASH, 1500 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.cash_amount,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_CASH, 1510 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.btn_cash,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_ADD_CASH, 1520 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.btn_withdraw,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_WITHDRAW, 1530 + widgetId)
      )
    }
  }
}
