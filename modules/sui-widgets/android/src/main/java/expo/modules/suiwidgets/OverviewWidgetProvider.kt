package expo.modules.suiwidgets

import android.content.Context
import android.widget.RemoteViews

class OverviewWidgetProvider : SuiWidgetProvider() {
  override fun buildRemoteViews(context: Context, widgetId: Int): RemoteViews {
    val data = WidgetData.load(context)
    return RemoteViews(context.packageName, R.layout.widget_overview).apply {
      setTextViewText(R.id.today_amount, data.money(data.todayTotal))
      setTextViewText(R.id.month_amount, data.money(data.monthTotal))
      setTextViewText(R.id.cash_amount, data.money(data.cashOnHand))
      setTextViewText(R.id.due_count, data.dueSoonCount.toString())
      setOnClickPendingIntent(
        R.id.stat_today,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_DASHBOARD, 1600 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.stat_month,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_DASHBOARD, 1610 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.stat_cash,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_CASH, 1620 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.stat_due,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_BILLS, 1630 + widgetId)
      )
    }
  }
}
