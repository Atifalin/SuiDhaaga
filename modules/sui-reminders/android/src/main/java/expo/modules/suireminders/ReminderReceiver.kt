package expo.modules.suireminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.util.Locale
import kotlin.concurrent.thread

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pendingResult = goAsync()
    val appContext = context.applicationContext
    thread {
      try {
        when (intent.action) {
          ReminderScheduler.ACTION_FIRE -> handleFire(appContext, intent)
          ReminderNotifications.ACTION_SNOOZE -> handleSnooze(appContext, intent)
          else -> ReminderScheduler.scheduleNext(appContext)
        }
      } catch (_: Exception) {
        try {
          ReminderScheduler.scheduleNext(appContext)
        } catch (_: Exception) {
        }
      } finally {
        pendingResult.finish()
      }
    }
  }

  private fun handleFire(context: Context, intent: Intent) {
    val key = intent.getStringExtra(ReminderScheduler.EXTRA_KEY).orEmpty()
    val type = intent.getStringExtra(ReminderScheduler.EXTRA_TYPE).orEmpty()
    val refId = intent.getStringExtra(ReminderScheduler.EXTRA_REF_ID)?.takeIf { it.isNotBlank() }
    val oneShot = intent.getBooleanExtra(ReminderScheduler.EXTRA_ONE_SHOT, false)

    if (key.isBlank() || type.isBlank()) {
      ReminderScheduler.scheduleNext(context)
      return
    }

    if (oneShot) ReminderScheduler.markFired(context, key)
    val job = ReminderJob(key, type, refId, System.currentTimeMillis(), oneShot)
    val content = contentFor(context, job)
    if (content != null) {
      val snoozeMinutes = DailyReminderStore.config(context).snoozeMinutes
      ReminderNotifications.post(context, job, content, snoozeMinutes)
    }
    ReminderScheduler.scheduleNext(context)
  }

  private fun handleSnooze(context: Context, intent: Intent) {
    val key = intent.getStringExtra(ReminderScheduler.EXTRA_KEY).orEmpty()
    val type = intent.getStringExtra(ReminderScheduler.EXTRA_TYPE).orEmpty()
    if (key.isBlank() || type.isBlank()) return
    val refId = intent.getStringExtra(ReminderScheduler.EXTRA_REF_ID)?.takeIf { it.isNotBlank() }
    val minutes = DailyReminderStore.config(context).snoozeMinutes
    ReminderScheduler.scheduleSnooze(
      context,
      ReminderJob(key, type, refId, System.currentTimeMillis(), oneShot = true),
      minutes
    )
  }

  private fun contentFor(context: Context, job: ReminderJob): ReminderContent? = when (job.type) {
    "daily" -> dailyContent(context)
    "loan" -> job.refId?.let { loanContent(context, it) }
    "bill" -> job.refId?.let { billContent(context, it) }
    else -> null
  }

  private fun dailyContent(context: Context): ReminderContent? {
    val config = DailyReminderStore.config(context)
    if (!config.enabled) return null
    val todayIndex = ReminderScheduler.todayIndex()
    if (!config.days.contains(todayIndex)) return null
    if (config.smartSkip && ReminderDatabase.hasLoggedToday(context)) return null

    val body = when (config.textMode) {
      "funny" -> DailyReminderStore.pickFunnyMessage(context)
      "custom" -> config.customText.ifBlank { "Time to log today's expenses." }
      else -> "Time to log today's expenses."
    }
    return ReminderContent(
      title = "Log today's expenses",
      body = body,
      tone = config.tone,
      vibrate = config.vibrate,
      launchAction = "add_card",
      showQuickActions = true,
    )
  }

  private fun loanContent(context: Context, id: String): ReminderContent? {
    val loan = ReminderDatabase.loanById(context, id) ?: return null
    if (!loan.reminderEnabled || loan.status != "active") return null
    val outstanding = ReminderDatabase.loanOutstanding(context, loan)
    if (outstanding <= 0.0) return null
    val amount = formatAmount(ReminderDatabase.currency(context), outstanding)
    val title = if (loan.direction == "lent") {
      "$amount due from ${loan.personName}"
    } else {
      "You owe ${loan.personName} $amount"
    }
    val due = ReminderScheduler.parseDate(loan.dueDate)
    val body = if (due != null) {
      val days = ReminderScheduler.daysUntil(due)
      when {
        days > 0 -> "Due in $days day${if (days == 1L) "" else "s"}. Outstanding: $amount."
        days == 0L -> "Due today. Outstanding: $amount."
        else -> "Overdue by ${-days} day${if (days == -1L) "" else "s"}. Outstanding: $amount."
      }
    } else {
      "Outstanding balance: $amount."
    }
    val daily = DailyReminderStore.config(context)
    return ReminderContent(
      title = title,
      body = body,
      tone = validTone(loan.reminderTone ?: daily.tone),
      vibrate = daily.vibrate,
      launchAction = "open_loans",
      showQuickActions = false,
    )
  }

  private fun billContent(context: Context, occurrenceId: String): ReminderContent? {
    val bill = ReminderDatabase.billByOccurrenceId(context, occurrenceId) ?: return null
    val currency = ReminderDatabase.currency(context)
    val amount = bill.amount?.let { formatAmount(currency, it) }
    val due = ReminderScheduler.parseDate(bill.dueDate)
    val days = if (due != null) ReminderScheduler.daysUntil(due) else 0L
    val dueText = when {
      days > 0 -> "due in $days day${if (days == 1L) "" else "s"}"
      days == 0L -> "due today"
      else -> "overdue by ${-days} day${if (days == -1L) "" else "s"}"
    }
    val amountText = amount?.let { " Amount: $it." } ?: ""
    val daily = DailyReminderStore.config(context)
    return ReminderContent(
      title = "${bill.name} reminder",
      body = "Your ${bill.name} bill is $dueText.$amountText",
      tone = validTone(bill.reminderTone ?: daily.tone),
      vibrate = daily.vibrate,
      launchAction = "open_bills",
      showQuickActions = false,
    )
  }

  private fun formatAmount(currency: String, amount: Double): String {
    val rounded = if (amount % 1.0 == 0.0) {
      String.format(Locale.US, "%,.0f", amount)
    } else {
      String.format(Locale.US, "%,.2f", amount)
    }
    return currency + rounded
  }
}
