package expo.modules.suireminders

import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import org.json.JSONArray
import java.io.File

object ReminderDatabase {
  private fun open(context: Context): SQLiteDatabase? {
    val file = File(context.filesDir, "SQLite/suidhaaga.db")
    if (!file.exists()) return null
    return try {
      SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READONLY)
    } catch (_: Exception) {
      null
    }
  }

  fun hasLoggedToday(context: Context): Boolean {
    val today = ReminderScheduler.todayString()
    return withDatabase(context) { db ->
      var count = 0.0
      if (tableExists(db, "transactions")) {
        count += scalarDouble(
          db,
          "SELECT COUNT(*) FROM transactions WHERE is_deleted = 0 AND substr(transaction_date, 1, 10) = ?",
          arrayOf(today)
        )
      }
      if (tableExists(db, "account_entries")) {
        count += scalarDouble(
          db,
          "SELECT COUNT(*) FROM account_entries WHERE is_deleted = 0 AND entry_date = ?",
          arrayOf(today)
        )
      }
      count > 0.0
    } ?: false
  }

  fun activeLoans(context: Context): List<LoanReminderRow> {
    return withDatabase(context) { db ->
      if (!tableExists(db, "loans")) return@withDatabase emptyList<LoanReminderRow>()
      val rows = mutableListOf<LoanReminderRow>()
      db.rawQuery(
        "SELECT id, direction, person_name, principal_amount, start_date, due_date, status, reminder_enabled, reminder_time, reminder_tone, reminder_offsets, recurring_reminder FROM loans WHERE status = 'active' AND reminder_enabled = 1",
        emptyArray<String>()
      ).use { cursor ->
        while (cursor.moveToNext()) rows.add(mapLoan(cursor))
      }
      rows
    } ?: emptyList()
  }

  fun loanById(context: Context, id: String): LoanReminderRow? {
    return withDatabase(context) { db ->
      if (!tableExists(db, "loans")) return@withDatabase null
      db.rawQuery(
        "SELECT id, direction, person_name, principal_amount, start_date, due_date, status, reminder_enabled, reminder_time, reminder_tone, reminder_offsets, recurring_reminder FROM loans WHERE id = ? LIMIT 1",
        arrayOf(id)
      ).use { cursor ->
        if (cursor.moveToFirst()) mapLoan(cursor) else null
      }
    }
  }

  fun loanOutstanding(context: Context, loan: LoanReminderRow): Double {
    return withDatabase(context) { db ->
      if (!tableExists(db, "loan_entries")) return@withDatabase loan.principalAmount
      val delta = scalarDouble(
        db,
        "SELECT COALESCE(SUM(CASE kind WHEN 'addition' THEN amount WHEN 'adjustment' THEN amount WHEN 'payment' THEN -amount WHEN 'forgiveness' THEN -amount ELSE 0 END), 0) FROM loan_entries WHERE loan_id = ?",
        arrayOf(loan.id)
      )
      loan.principalAmount + delta
    } ?: loan.principalAmount
  }

  fun pendingBillRows(context: Context): List<BillReminderRow> {
    return withDatabase(context) { db ->
      if (!tableExists(db, "bill_occurrences") || !tableExists(db, "bill_reminders")) return@withDatabase emptyList<BillReminderRow>()
      val rows = mutableListOf<BillReminderRow>()
      db.rawQuery(
        "SELECT o.id, b.id, b.name, o.amount, o.due_date, b.time, b.reminder_tone, b.reminder_offsets FROM bill_occurrences o INNER JOIN bill_reminders b ON b.id = o.bill_id WHERE o.status = 'pending' AND b.active = 1",
        emptyArray<String>()
      ).use { cursor ->
        while (cursor.moveToNext()) rows.add(mapBill(cursor))
      }
      rows
    } ?: emptyList()
  }

  fun billByOccurrenceId(context: Context, occurrenceId: String): BillReminderRow? {
    return withDatabase(context) { db ->
      if (!tableExists(db, "bill_occurrences") || !tableExists(db, "bill_reminders")) return@withDatabase null
      db.rawQuery(
        "SELECT o.id, b.id, b.name, o.amount, o.due_date, b.time, b.reminder_tone, b.reminder_offsets FROM bill_occurrences o INNER JOIN bill_reminders b ON b.id = o.bill_id WHERE o.id = ? AND o.status = 'pending' AND b.active = 1 LIMIT 1",
        arrayOf(occurrenceId)
      ).use { cursor ->
        if (cursor.moveToFirst()) mapBill(cursor) else null
      }
    }
  }

  fun currency(context: Context): String {
    return withDatabase(context) { db ->
      if (!tableExists(db, "settings")) return@withDatabase "₹"
      scalarString(db, "SELECT value FROM settings WHERE key = 'currency'", emptyArray<String>()) ?: "₹"
    } ?: "₹"
  }

  private fun mapLoan(cursor: Cursor): LoanReminderRow {
    return LoanReminderRow(
      id = cursor.getString(0),
      direction = cursor.getString(1),
      personName = cursor.getString(2),
      principalAmount = cursor.getDouble(3),
      startDate = cursor.getString(4),
      dueDate = if (cursor.isNull(5)) null else cursor.getString(5),
      status = cursor.getString(6),
      reminderEnabled = cursor.getInt(7) == 1,
      reminderTime = cursor.getString(8) ?: "19:00",
      reminderTone = if (cursor.isNull(9)) null else cursor.getString(9),
      reminderOffsets = parseIntList(if (cursor.isNull(10)) null else cursor.getString(10), listOf(7, 1, 0)),
      recurringReminder = cursor.getString(11) ?: "none",
    )
  }

  private fun mapBill(cursor: Cursor): BillReminderRow {
    return BillReminderRow(
      occurrenceId = cursor.getString(0),
      billId = cursor.getString(1),
      name = cursor.getString(2),
      amount = if (cursor.isNull(3)) null else cursor.getDouble(3),
      dueDate = cursor.getString(4),
      time = cursor.getString(5) ?: "09:00",
      reminderTone = if (cursor.isNull(6)) null else cursor.getString(6),
      reminderOffsets = parseIntList(if (cursor.isNull(7)) null else cursor.getString(7), listOf(1, 0)),
    )
  }

  fun parseIntList(raw: String?, fallback: List<Int>): List<Int> {
    if (raw.isNullOrBlank()) return fallback
    return try {
      val arr = JSONArray(raw)
      val out = mutableListOf<Int>()
      for (i in 0 until arr.length()) out.add(arr.optInt(i))
      if (out.isEmpty()) fallback else out.distinct()
    } catch (_: Exception) {
      fallback
    }
  }

  private fun tableExists(db: SQLiteDatabase, name: String): Boolean =
    scalarDouble(db, "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?", arrayOf(name)) > 0.0

  private fun scalarDouble(db: SQLiteDatabase, sql: String, args: Array<String>): Double {
    db.rawQuery(sql, args).use { cursor ->
      return if (cursor.moveToFirst()) cursor.getDouble(0) else 0.0
    }
  }

  private fun scalarString(db: SQLiteDatabase, sql: String, args: Array<String>): String? {
    db.rawQuery(sql, args).use { cursor ->
      return if (cursor.moveToFirst() && !cursor.isNull(0)) cursor.getString(0) else null
    }
  }

  private fun <T> withDatabase(context: Context, block: (SQLiteDatabase) -> T): T? {
    val db = open(context) ?: return null
    return try {
      block(db)
    } catch (_: Exception) {
      null
    } finally {
      try {
        db.close()
      } catch (_: Exception) {
      }
    }
  }
}
