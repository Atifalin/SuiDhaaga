package expo.modules.suireminders

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar
import java.util.TimeZone

object ReminderScheduler {
  const val ACTION_FIRE = "expo.modules.suireminders.ACTION_FIRE"
  const val EXTRA_KEY = "key"
  const val EXTRA_TYPE = "type"
  const val EXTRA_REF_ID = "refId"
  const val EXTRA_ONE_SHOT = "oneShot"

  private const val PREFS = "sui_reminder_jobs"
  private const val KEY_FIRED = "fired_keys"
  private const val MAIN_REQUEST_CODE = 4100
  private const val MISSED_GRACE_MS = 36L * 60L * 60L * 1000L

  fun scheduleNext(context: Context) {
    val job = nextJob(context)
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val pending = if (job != null) mainPendingIntent(context, job) else emptyMainPendingIntent(context)
    try {
      alarmManager.cancel(pending)
      if (job != null) {
        if (canScheduleExact(context)) {
          alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, job.triggerAt, pending)
        } else {
          alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, job.triggerAt, pending)
        }
      }
    } catch (_: Exception) {
      // Scheduling must never crash the app or a receiver.
    }
  }

  fun scheduleSnooze(context: Context, job: ReminderJob, minutes: Int) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val now = System.currentTimeMillis()
    val triggerAt = now + minutes.coerceIn(1, 24 * 60) * 60_000L
    val requestCode = 5_000 + (job.key.hashCode() and 0x7fffffff) % 100_000
    val intent = Intent(context, ReminderReceiver::class.java).apply {
      action = ACTION_FIRE
      putExtra(EXTRA_KEY, job.key + ":snooze:" + now)
      putExtra(EXTRA_TYPE, job.type)
      putExtra(EXTRA_REF_ID, job.refId ?: "")
      putExtra(EXTRA_ONE_SHOT, true)
    }
    val pending = PendingIntent.getBroadcast(context, requestCode, intent, pendingFlags())
    try {
      if (canScheduleExact(context)) {
        alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending)
      } else {
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending)
      }
    } catch (_: Exception) {
    }
  }

  fun canScheduleExact(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < 31) return true
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
    return alarmManager.canScheduleExactAlarms()
  }

  fun nextJob(context: Context): ReminderJob? {
    val now = System.currentTimeMillis()
    val jobs = mutableListOf<ReminderJob>()
    nextDailyJob(context, now)?.let(jobs::add)
    jobs.addAll(nextLoanJobs(context, now))
    jobs.addAll(nextBillJobs(context, now))
    return jobs.minByOrNull { it.triggerAt }
  }

  fun markFired(context: Context, key: String) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val current = prefs.getStringSet(KEY_FIRED, null)?.toMutableSet() ?: mutableSetOf()
    if (current.size > 500) current.clear()
    current.add(key)
    prefs.edit().putStringSet(KEY_FIRED, current).apply()
  }

  fun wasFired(context: Context, key: String): Boolean {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    return prefs.getStringSet(KEY_FIRED, null)?.contains(key) == true
  }

  private fun nextDailyJob(context: Context, now: Long): ReminderJob? {
    val config = DailyReminderStore.config(context)
    if (!config.enabled) return null
    val times = config.times.mapNotNull(::parseTime).distinct().sorted()
    if (times.isEmpty()) return null

    val today = startOfToday()
    var best = Long.MAX_VALUE
    for (dayOffset in 0..8) {
      val date = copyDate(today).apply { add(Calendar.DAY_OF_YEAR, dayOffset) }
      val dayIndex = date.get(Calendar.DAY_OF_WEEK) - 1 // Calendar Sunday=1; app uses Sunday=0
      if (!config.days.contains(dayIndex)) continue
      for (minutes in times) {
        val candidate = atTime(date, minutes).timeInMillis
        if (candidate > now && candidate < best) best = candidate
      }
      if (best != Long.MAX_VALUE) break
    }
    if (best == Long.MAX_VALUE) return null
    return ReminderJob("daily:$best", "daily", null, best, oneShot = false)
  }

  private fun nextLoanJobs(context: Context, now: Long): List<ReminderJob> {
    val out = mutableListOf<ReminderJob>()
    for (loan in ReminderDatabase.activeLoans(context)) {
      val minutes = parseTime(loan.reminderTime) ?: 19 * 60
      val due = parseDate(loan.dueDate)
      if (due != null) {
        for (offset in loan.reminderOffsets.distinct()) {
          val triggerDateTime = atTime(due, minutes).apply { add(Calendar.DAY_OF_YEAR, -offset) }
          val key = "loan:${loan.id}:due:${loan.dueDate}:offset:$offset"
          if (wasFired(context, key)) continue
          val trigger = triggerDateTime.timeInMillis
          when {
            trigger > now -> out.add(ReminderJob(key, "loan", loan.id, trigger, oneShot = true))
            now - trigger <= MISSED_GRACE_MS -> out.add(ReminderJob(key, "loan", loan.id, now + 10_000, oneShot = true))
          }
        }
      }

      if (loan.recurringReminder != "none") {
        val anchor = due ?: parseDate(loan.startDate)
        if (anchor != null) {
          var next = atTime(anchor, minutes).timeInMillis
          var guard = 0
          while (next <= now && guard < 600) {
            next = advance(next, loan.recurringReminder)
            guard++
          }
          if (next > now) {
            out.add(ReminderJob("loan:${loan.id}:recurring", "loan", loan.id, next, oneShot = false))
          }
        }
      }
    }
    return out
  }

  private fun nextBillJobs(context: Context, now: Long): List<ReminderJob> {
    val out = mutableListOf<ReminderJob>()
    for (bill in ReminderDatabase.pendingBillRows(context)) {
      val due = parseDate(bill.dueDate) ?: continue
      val minutes = parseTime(bill.time) ?: 9 * 60
      for (offset in bill.reminderOffsets.distinct()) {
        val key = "bill:${bill.occurrenceId}:offset:$offset"
        if (wasFired(context, key)) continue
        val trigger = atTime(due, minutes).apply { add(Calendar.DAY_OF_YEAR, -offset) }.timeInMillis
        when {
          trigger > now -> out.add(ReminderJob(key, "bill", bill.occurrenceId, trigger, oneShot = true))
          now - trigger <= MISSED_GRACE_MS -> out.add(ReminderJob(key, "bill", bill.occurrenceId, now + 10_000, oneShot = true))
        }
      }
    }
    return out
  }

  private fun advance(value: Long, recurrence: String): Long {
    val calendar = Calendar.getInstance().apply { timeInMillis = value }
    when (recurrence) {
      "weekly" -> calendar.add(Calendar.WEEK_OF_YEAR, 1)
      "monthly" -> calendar.add(Calendar.MONTH, 1)
      else -> calendar.add(Calendar.DAY_OF_YEAR, 1)
    }
    return calendar.timeInMillis
  }

  private fun mainPendingIntent(context: Context, job: ReminderJob): PendingIntent {
    val intent = Intent(context, ReminderReceiver::class.java).apply {
      action = ACTION_FIRE
      putExtra(EXTRA_KEY, job.key)
      putExtra(EXTRA_TYPE, job.type)
      putExtra(EXTRA_REF_ID, job.refId ?: "")
      putExtra(EXTRA_ONE_SHOT, job.oneShot)
    }
    return PendingIntent.getBroadcast(context, MAIN_REQUEST_CODE, intent, pendingFlags())
  }

  private fun emptyMainPendingIntent(context: Context): PendingIntent {
    val intent = Intent(context, ReminderReceiver::class.java).apply { action = ACTION_FIRE }
    return PendingIntent.getBroadcast(context, MAIN_REQUEST_CODE, intent, pendingFlags())
  }

  private fun pendingFlags(): Int = PendingIntent.FLAG_UPDATE_CURRENT or
    (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)

  /** Parses HH:mm into minutes after midnight. */
  fun parseTime(value: String?): Int? {
    if (value.isNullOrBlank()) return null
    return try {
      val parts = value.split(":")
      if (parts.size < 2) return null
      val hour = parts[0].toInt().coerceIn(0, 23)
      val minute = parts[1].toInt().coerceIn(0, 59)
      hour * 60 + minute
    } catch (_: Exception) {
      null
    }
  }

  /** Parses a local YYYY-MM-DD date into a midnight Calendar. */
  fun parseDate(value: String?): Calendar? {
    if (value.isNullOrBlank()) return null
    return try {
      val raw = value.take(10).split("-")
      if (raw.size != 3) return null
      val year = raw[0].toInt()
      val month = raw[1].toInt()
      val day = raw[2].toInt()
      if (month !in 1..12 || day !in 1..31) return null
      Calendar.getInstance().apply {
        clear()
        set(year, month - 1, day, 0, 0, 0)
        set(Calendar.MILLISECOND, 0)
      }
    } catch (_: Exception) {
      null
    }
  }

  fun todayIndex(): Int = Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1

  fun daysUntil(date: Calendar?): Long {
    if (date == null) return 0L
    return (utcMidnight(date) - utcMidnight(startOfToday())) / 86_400_000L
  }

  fun todayString(): String {
    val now = Calendar.getInstance()
    return String.format(
      java.util.Locale.US,
      "%04d-%02d-%02d",
      now.get(Calendar.YEAR),
      now.get(Calendar.MONTH) + 1,
      now.get(Calendar.DAY_OF_MONTH)
    )
  }

  private fun utcMidnight(date: Calendar): Long {
    val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"))
    utc.clear()
    utc.set(date.get(Calendar.YEAR), date.get(Calendar.MONTH), date.get(Calendar.DAY_OF_MONTH), 0, 0, 0)
    return utc.timeInMillis
  }

  private fun startOfToday(): Calendar = Calendar.getInstance().apply {
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
  }

  private fun copyDate(date: Calendar): Calendar = date.clone() as Calendar

  private fun atTime(date: Calendar, minutesAfterMidnight: Int): Calendar {
    return copyDate(date).apply {
      set(Calendar.HOUR_OF_DAY, minutesAfterMidnight / 60)
      set(Calendar.MINUTE, minutesAfterMidnight % 60)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
  }
}
