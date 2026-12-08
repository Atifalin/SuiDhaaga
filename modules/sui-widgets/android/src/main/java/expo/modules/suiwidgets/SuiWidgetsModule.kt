package expo.modules.suiwidgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SuiWidgetsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SuiWidgets")

    Function("refreshWidgets") {
      val context = appContext.reactContext ?: return@Function null
      WidgetActions.refreshAllWidgets(context)
      null
    }

    Function("canPinWidgets") {
      if (Build.VERSION.SDK_INT < 26) return@Function false
      val context = appContext.reactContext ?: return@Function false
      AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported
    }

    Function("pinWidget") { kind: String ->
      if (Build.VERSION.SDK_INT < 26) return@Function false
      val context = appContext.reactContext ?: return@Function false
      val manager = AppWidgetManager.getInstance(context)
      if (!manager.isRequestPinAppWidgetSupported) return@Function false
      val provider = when (kind) {
        "quickAdd" -> QuickAddWidgetProvider::class.java
        "quickActions" -> QuickActionsWidgetProvider::class.java
        "cash" -> CashWidgetProvider::class.java
        "overview" -> OverviewWidgetProvider::class.java
        "dashboard" -> DashboardWidgetProvider::class.java
        else -> return@Function false
      }
      val callback = WidgetActions.launchPendingIntent(
        context,
        WidgetActions.ACTION_OPEN_HOME,
        9000 + kind.hashCode()
      )
      manager.requestPinAppWidget(ComponentName(context, provider), null, callback)
    }
  }
}
