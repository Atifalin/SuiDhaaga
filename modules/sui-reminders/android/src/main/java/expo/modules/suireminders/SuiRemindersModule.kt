package expo.modules.suireminders

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SuiRemindersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SuiReminders")

    Function("configureDaily") { configJson: String, funnyMessagesJson: String ->
      val context = appContext.reactContext ?: return@Function null
      DailyReminderStore.write(context, configJson, funnyMessagesJson)
      ReminderScheduler.scheduleNext(context)
      null
    }

    Function("syncReminders") {
      val context = appContext.reactContext ?: return@Function null
      ReminderScheduler.scheduleNext(context)
      null
    }

    Function("canScheduleExactAlarms") {
      val context = appContext.reactContext ?: return@Function false
      ReminderScheduler.canScheduleExact(context)
    }

    Function("openExactAlarmSettings") {
      val context = appContext.reactContext ?: return@Function null
      if (Build.VERSION.SDK_INT >= 31) {
        val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
          data = Uri.parse("package:" + context.packageName)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
          context.startActivity(intent)
        } catch (_: Exception) {
        }
      }
      null
    }

    Function("sendTestReminder") {
      val context = appContext.reactContext ?: return@Function null
      val config = DailyReminderStore.config(context)
      val body = when (config.textMode) {
        "funny" -> DailyReminderStore.pickFunnyMessage(context)
        "custom" -> config.customText.ifBlank { "Time to log today's expenses." }
        else -> "Time to log today's expenses."
      }
      val job = ReminderJob("test:" + System.currentTimeMillis(), "daily", null, System.currentTimeMillis(), true)
      ReminderNotifications.post(
        context,
        job,
        ReminderContent(
          title = "Log today's expenses",
          body = body,
          tone = config.tone,
          vibrate = config.vibrate,
          launchAction = "add_card",
          showQuickActions = true,
        ),
        config.snoozeMinutes
      )
      null
    }
  }
}
