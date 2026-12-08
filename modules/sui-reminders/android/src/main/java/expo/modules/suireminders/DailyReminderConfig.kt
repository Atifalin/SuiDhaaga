package expo.modules.suireminders

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

private const val PREFS = "sui_reminders"
private const val KEY_CONFIG = "daily_config"
private const val KEY_FUNNY = "funny_messages"
private const val KEY_LAST_FUNNY = "last_funny_index"

data class DailyReminderConfig(
  val enabled: Boolean = true,
  val times: List<String> = listOf("19:00"),
  val days: Set<Int> = (0..6).toSet(),
  val tone: String = "soft_chime",
  val textMode: String = "default",
  val customText: String = "",
  val smartSkip: Boolean = true,
  val vibrate: Boolean = true,
  val snoozeMinutes: Int = 60,
)

object DailyReminderStore {
  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun write(context: Context, configJson: String, funnyMessagesJson: String) {
    prefs(context).edit()
      .putString(KEY_CONFIG, configJson)
      .putString(KEY_FUNNY, funnyMessagesJson)
      .apply()
  }

  fun config(context: Context): DailyReminderConfig {
    val raw = prefs(context).getString(KEY_CONFIG, null) ?: return DailyReminderConfig()
    return try {
      val obj = JSONObject(raw)
      DailyReminderConfig(
        enabled = obj.optBoolean("enabled", true),
        times = stringArray(obj.optJSONArray("times")).ifEmpty { listOf("19:00") },
        days = intArray(obj.optJSONArray("days")).toSet().ifEmpty { (0..6).toSet() },
        tone = validTone(obj.optString("tone", "soft_chime")),
        textMode = obj.optString("textMode", "default"),
        customText = obj.optString("customText", ""),
        smartSkip = obj.optBoolean("smartSkip", true),
        vibrate = obj.optBoolean("vibrate", true),
        snoozeMinutes = obj.optInt("snoozeMinutes", 60).coerceIn(5, 24 * 60),
      )
    } catch (_: Exception) {
      DailyReminderConfig()
    }
  }

  fun funnyMessages(context: Context): List<String> {
    val raw = prefs(context).getString(KEY_FUNNY, null) ?: return emptyList()
    return try {
      stringArray(JSONArray(raw))
    } catch (_: Exception) {
      emptyList()
    }
  }

  fun pickFunnyMessage(context: Context): String {
    val messages = funnyMessages(context).filter { it.isNotBlank() }
    if (messages.isEmpty()) return "Time to log today's expenses."
    if (messages.size == 1) return messages[0]
    val p = prefs(context)
    val last = p.getInt(KEY_LAST_FUNNY, -1)
    var index = (0 until messages.size).random()
    if (index == last) index = (index + 1) % messages.size
    p.edit().putInt(KEY_LAST_FUNNY, index).apply()
    return messages[index]
  }

  private fun stringArray(arr: JSONArray?): List<String> {
    if (arr == null) return emptyList()
    val out = mutableListOf<String>()
    for (i in 0 until arr.length()) out.add(arr.optString(i))
    return out
  }

  private fun intArray(arr: JSONArray?): List<Int> {
    if (arr == null) return emptyList()
    val out = mutableListOf<Int>()
    for (i in 0 until arr.length()) out.add(arr.optInt(i))
    return out
  }
}

fun validTone(tone: String?): String = when (tone) {
  "coin_pop", "alert_pulse", "soft_chime" -> tone
  else -> "soft_chime"
}
