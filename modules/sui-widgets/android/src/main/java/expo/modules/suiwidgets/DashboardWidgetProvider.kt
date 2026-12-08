package expo.modules.suiwidgets

import android.content.Context
import android.widget.RemoteViews

class DashboardWidgetProvider : SuiWidgetProvider() {
  override fun buildRemoteViews(context: Context, widgetId: Int): RemoteViews {
    val data = WidgetData.load(context)
    return RemoteViews(context.packageName, R.layout.widget_dashboard).apply {
      setTextViewText(R.id.today_amount, "Today ${data.money(data.todayTotal)}")
      setTextViewText(R.id.month_amount, data.money(data.monthTotal))
      setTextViewText(R.id.cash_amount, data.money(data.cashOnHand))
      setTextViewText(
        R.id.due_count,
        if (data.dueSoonCount == 1) "1 due soon" else "${data.dueSoonCount} due soon"
      )
      setTextViewText(
        R.id.nature_amounts,
        "${data.money(data.accheTotal)} / ${data.money(data.faltuTotal)}"
      )
      setTextViewText(R.id.top_category, data.topCategory ?: "No top category")

      setOnClickPendingIntent(
        R.id.open_app,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_HOME, 1700 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.btn_card,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_ADD_CARD, 1710 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.btn_cash,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_ADD_CASH, 1720 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.stat_month,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_DASHBOARD, 1730 + widgetId)
      )
      setOnClickPendingIntent(
        R.id.stat_cash,
        WidgetActions.launchPendingIntent(context, WidgetActions.ACTION_OPEN_CASH, 1740 + widgetId)
      )
    }
  }
}
