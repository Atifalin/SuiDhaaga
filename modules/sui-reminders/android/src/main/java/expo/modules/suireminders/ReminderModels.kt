package expo.modules.suireminders

data class ReminderJob(
  val key: String,
  val type: String,
  val refId: String?,
  val triggerAt: Long,
  val oneShot: Boolean,
)

data class ReminderContent(
  val title: String,
  val body: String,
  val tone: String,
  val vibrate: Boolean,
  val launchAction: String,
  val showQuickActions: Boolean,
)

data class LoanReminderRow(
  val id: String,
  val direction: String,
  val personName: String,
  val principalAmount: Double,
  val startDate: String,
  val dueDate: String?,
  val status: String,
  val reminderEnabled: Boolean,
  val reminderTime: String,
  val reminderTone: String?,
  val reminderOffsets: List<Int>,
  val recurringReminder: String,
)

data class BillReminderRow(
  val occurrenceId: String,
  val billId: String,
  val name: String,
  val amount: Double?,
  val dueDate: String,
  val time: String,
  val reminderTone: String?,
  val reminderOffsets: List<Int>,
)
