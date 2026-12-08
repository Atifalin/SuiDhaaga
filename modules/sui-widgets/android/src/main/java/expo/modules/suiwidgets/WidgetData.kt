package expo.modules.suiwidgets

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import java.io.File
import java.text.NumberFormat
import java.util.Calendar
import java.util.Locale
import kotlin.math.abs

data class WidgetSnapshot(
  val currency: String = "₹",
  val todayTotal: Double = 0.0,
  val monthTotal: Double = 0.0,
  val cashOnHand: Double = 0.0,
  val accheTotal: Double = 0.0,
  val faltuTotal: Double = 0.0,
  val dueSoonCount: Int = 0,
  val topCategory: String? = null,
) {
  fun money(amount: Double): String = WidgetData.formatMoney(amount, currency)
}

object WidgetData {
  fun load(context: Context): WidgetSnapshot {
    val dbFile = File(context.filesDir, "SQLite/suidhaaga.db")
    if (!dbFile.exists()) return WidgetSnapshot()

    var db: SQLiteDatabase? = null
    return try {
      db = SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READONLY)
      val calendar = Calendar.getInstance()
      val todayString = dateString(calendar)
      val monthStartCalendar = calendar.clone() as Calendar
      monthStartCalendar.set(Calendar.DAY_OF_MONTH, 1)
      val monthStart = dateString(monthStartCalendar)
      val monthEndCalendar = calendar.clone() as Calendar
      monthEndCalendar.set(Calendar.DAY_OF_MONTH, calendar.getActualMaximum(Calendar.DAY_OF_MONTH))
      val monthEnd = dateString(monthEndCalendar)
      val nextWeekCalendar = calendar.clone() as Calendar
      nextWeekCalendar.add(Calendar.DAY_OF_YEAR, 7)
      val nextWeek = dateString(nextWeekCalendar)

      val currency = scalarString(db, "SELECT value FROM settings WHERE key = 'currency'", emptyArray<String>()) ?: "₹"
      val todayCards = if (tableExists(db, "transactions")) {
        scalarDouble(
          db,
          "SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE is_deleted = 0 AND substr(transaction_date, 1, 10) = ?",
          arrayOf(todayString)
        )
      } else 0.0
      val todayAccounts = if (tableExists(db, "account_entries")) {
        scalarDouble(
          db,
          "SELECT COALESCE(SUM(amount), 0) FROM account_entries WHERE is_deleted = 0 AND kind = 'spend' AND entry_date = ?",
          arrayOf(todayString)
        )
      } else 0.0
      val monthCards = if (tableExists(db, "transactions")) {
        scalarDouble(
          db,
          "SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE is_deleted = 0 AND substr(transaction_date, 1, 10) >= ? AND substr(transaction_date, 1, 10) <= ?",
          arrayOf(monthStart, monthEnd)
        )
      } else 0.0
      val monthAccounts = if (tableExists(db, "account_entries")) {
        scalarDouble(
          db,
          "SELECT COALESCE(SUM(amount), 0) FROM account_entries WHERE is_deleted = 0 AND kind = 'spend' AND entry_date >= ? AND entry_date <= ?",
          arrayOf(monthStart, monthEnd)
        )
      } else 0.0
      val cash = if (tableExists(db, "account_entries")) {
        scalarDouble(
          db,
          "SELECT COALESCE(SUM(CASE WHEN kind = 'adjustment' THEN amount WHEN kind = 'withdrawal' THEN amount WHEN kind = 'spend' AND account_id = 'cash' THEN -amount ELSE 0 END), 0) FROM account_entries WHERE is_deleted = 0",
          emptyArray<String>()
        )
      } else 0.0

      val acche = monthNatureTotal(db, monthStart, monthEnd, "acche")
      val faltu = monthNatureTotal(db, monthStart, monthEnd, "faltu")
      val dueSoon = dueSoonCount(db, todayString, nextWeek)
      val topCategory = topCategory(db, monthStart, monthEnd)

      WidgetSnapshot(
        currency = currency,
        todayTotal = todayCards + todayAccounts,
        monthTotal = monthCards + monthAccounts,
        cashOnHand = cash,
        accheTotal = acche,
        faltuTotal = faltu,
        dueSoonCount = dueSoon,
        topCategory = topCategory,
      )
    } catch (_: Exception) {
      WidgetSnapshot()
    } finally {
      try {
        db?.close()
      } catch (_: Exception) {
      }
    }
  }

  private fun dateString(calendar: Calendar): String {
    return String.format(
      Locale.US,
      "%04d-%02d-%02d",
      calendar.get(Calendar.YEAR),
      calendar.get(Calendar.MONTH) + 1,
      calendar.get(Calendar.DAY_OF_MONTH)
    )
  }

  fun formatMoney(amount: Double, currency: String): String {
    val formatter = NumberFormat.getNumberInstance(Locale("en", "IN"))
    val whole = abs(amount) % 1.0 < 0.005
    formatter.maximumFractionDigits = if (whole) 0 else 2
    formatter.minimumFractionDigits = 0
    val sign = if (amount < 0) "−" else ""
    return "$sign$currency${formatter.format(abs(amount))}"
  }

  private fun monthNatureTotal(db: SQLiteDatabase, start: String, end: String, nature: String): Double {
    var total = 0.0
    if (tableExists(db, "transactions")) {
      total += scalarDouble(
        db,
        "SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE is_deleted = 0 AND expense_nature = ? AND substr(transaction_date, 1, 10) >= ? AND substr(transaction_date, 1, 10) <= ?",
        arrayOf(nature, start, end)
      )
    }
    if (tableExists(db, "account_entries")) {
      total += scalarDouble(
        db,
        "SELECT COALESCE(SUM(amount), 0) FROM account_entries WHERE is_deleted = 0 AND kind = 'spend' AND expense_nature = ? AND entry_date >= ? AND entry_date <= ?",
        arrayOf(nature, start, end)
      )
    }
    return total
  }

  private fun dueSoonCount(db: SQLiteDatabase, today: String, nextWeek: String): Int {
    var count = 0
    if (tableExists(db, "billing_statements")) {
      count += scalarDouble(
        db,
        "SELECT COUNT(*) FROM billing_statements WHERE payment_status != 'paid' AND substr(due_date, 1, 10) >= ? AND substr(due_date, 1, 10) <= ?",
        arrayOf(today, nextWeek)
      ).toInt()
    }
    if (tableExists(db, "loans")) {
      count += scalarDouble(
        db,
        "SELECT COUNT(*) FROM loans WHERE status = 'active' AND due_date IS NOT NULL AND due_date >= ? AND due_date <= ?",
        arrayOf(today, nextWeek)
      ).toInt()
    }
    if (tableExists(db, "bill_occurrences")) {
      count += scalarDouble(
        db,
        "SELECT COUNT(*) FROM bill_occurrences WHERE status = 'pending' AND due_date >= ? AND due_date <= ?",
        arrayOf(today, nextWeek)
      ).toInt()
    }
    return count
  }

  private fun topCategory(db: SQLiteDatabase, start: String, end: String): String? {
    if (!tableExists(db, "transactions") || !tableExists(db, "categories")) return null
    val accountPart = if (tableExists(db, "account_entries")) {
      " UNION ALL SELECT category_id, amount FROM account_entries WHERE is_deleted = 0 AND kind = 'spend' AND entry_date >= '$start' AND entry_date <= '$end' "
    } else ""
    val sql = """
      SELECT category_id, SUM(amount) AS total FROM (
        SELECT category_id, amount FROM transactions
        WHERE is_deleted = 0 AND substr(transaction_date, 1, 10) >= '$start' AND substr(transaction_date, 1, 10) <= '$end'
        $accountPart
      ) GROUP BY category_id ORDER BY total DESC LIMIT 1
    """.trimIndent()
    val categoryId = scalarString(db, sql, emptyArray<String>()) ?: return null
    val name = scalarString(db, "SELECT name FROM categories WHERE id = ?", arrayOf(categoryId)) ?: return null
    val icon = scalarString(db, "SELECT icon FROM categories WHERE id = ?", arrayOf(categoryId)) ?: ""
    return if (icon.isBlank()) name else "$icon $name"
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
}
