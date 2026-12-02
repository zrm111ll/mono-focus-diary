package com.mono.focusdiary.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.mono.focusdiary.data.AppDatabase
import com.mono.focusdiary.data.AppTab
import com.mono.focusdiary.data.FocusInputMode
import com.mono.focusdiary.data.FocusSessionEntity
import com.mono.focusdiary.data.JournalEntryEntity
import com.mono.focusdiary.data.MOOD_OPTIONS
import com.mono.focusdiary.data.PeriodType
import com.mono.focusdiary.data.SummaryFocusViewMode
import com.mono.focusdiary.data.TimerKind
import com.mono.focusdiary.data.TimerRunState
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.TemporalAdjusters
import java.time.temporal.WeekFields
import kotlin.math.max
import kotlin.math.roundToInt

data class TimerUiState(
    val kind: TimerKind = TimerKind.COUNTDOWN,
    val targetMinutes: Int = 25,
    val runState: TimerRunState = TimerRunState.IDLE,
    val elapsedMs: Long = 0L,
    val taskTitle: String = "",
    val category: String = "学习"
)

data class CategoryStat(
    val category: String,
    val minutes: Int,
    val percent: Int
)

data class GroupedTaskStat(
    val taskTitle: String,
    val category: String,
    val count: Int,
    val totalMinutes: Int
)

data class DayBarStat(
    val date: LocalDate,
    val label: String,
    val minutes: Int,
    val hasJournal: Boolean
)

data class MonthCellStat(
    val date: LocalDate?,
    val minutes: Int,
    val hasJournal: Boolean,
    val isToday: Boolean
)

data class PeriodSummaryUiState(
    val periodType: PeriodType = PeriodType.DAILY,
    val title: String = "",
    val subtitle: String = "",
    val daysCount: Int = 1,
    val totalMinutes: Int = 0,
    val sessionCount: Int = 0,
    val avgSessionMinutes: Int = 0,
    val activeFocusDays: Int = 0,
    val longestSessionMinutes: Int = 0,
    val uniqueCategoryCount: Int = 0,
    val journalCount: Int = 0,
    val journalWordCount: Int = 0,
    val categoryStats: List<CategoryStat> = emptyList(),
    val hourlyMinutes: List<Int> = List(24) { 0 },
    val weeklyBars: List<DayBarStat> = emptyList(),
    val monthlyCells: List<MonthCellStat> = emptyList(),
    val sessions: List<FocusSessionEntity> = emptyList(),
    val groupedTasks: List<GroupedTaskStat> = emptyList(),
    val journals: List<JournalEntryEntity> = emptyList()
)

@OptIn(ExperimentalCoroutinesApi::class)
class MonoViewModel(application: Application) : AndroidViewModel(application) {

    private val dao = AppDatabase.getInstance(application).monoDao()
    private val zoneId: ZoneId = ZoneId.systemDefault()

    val darkTheme = MutableStateFlow(false)
    val activeTab = MutableStateFlow(AppTab.FOCUS)
    val selectedDate = MutableStateFlow(LocalDate.now())
    val focusInputMode = MutableStateFlow(FocusInputMode.TIMER)
    val toastMessage = MutableStateFlow<String?>(null)

    val summaryPeriod = MutableStateFlow(PeriodType.DAILY)
    val summaryRefDate = MutableStateFlow(LocalDate.now())
    val summaryFocusViewMode = MutableStateFlow(SummaryFocusViewMode.CHRONOLOGICAL)

    private val _timerState = MutableStateFlow(TimerUiState())
    val timerState: StateFlow<TimerUiState> = _timerState

    private var timerJob: Job? = null
    private var accumulatedMs: Long = 0L
    private var startedAtRealtimeMs: Long = 0L
    private var sessionStartClockMs: Long = 0L

    val dayFocusSessions: StateFlow<List<FocusSessionEntity>> = selectedDate
        .flatMapLatest { date -> dao.observeFocusForDay(date.toEpochDay()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val dayJournalEntries: StateFlow<List<JournalEntryEntity>> = selectedDate
        .flatMapLatest { date -> dao.observeJournalsForDay(date.toEpochDay()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val summaryRangeFlow = combine(summaryPeriod, summaryRefDate) { period, ref ->
        computePeriodRange(period, ref)
    }

    val summaryState: StateFlow<PeriodSummaryUiState> = summaryRangeFlow
        .flatMapLatest { range ->
            combine(
                dao.observeFocusInRange(range.start.toEpochDay(), range.end.toEpochDay()),
                dao.observeJournalsInRange(range.start.toEpochDay(), range.end.toEpochDay())
            ) { sessions, journals ->
                buildPeriodSummary(range, sessions, journals)
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), PeriodSummaryUiState())

    fun toggleTheme() {
        darkTheme.value = !darkTheme.value
    }

    fun selectTab(tab: AppTab) {
        activeTab.value = tab
    }

    fun shiftSelectedDate(deltaDays: Long) {
        selectedDate.value = selectedDate.value.plusDays(deltaDays)
    }

    fun resetSelectedDateToToday() {
        selectedDate.value = LocalDate.now()
    }

    fun setFocusInputMode(mode: FocusInputMode) {
        focusInputMode.value = mode
    }

    fun clearToast() {
        toastMessage.value = null
    }

    private fun showToast(message: String) {
        toastMessage.value = message
    }

    // ==================== Timer Operations ====================
    fun setTimerKind(kind: TimerKind) {
        if (_timerState.value.runState != TimerRunState.IDLE) {
            showToast("请先重置计时器")
            return
        }
        _timerState.value = _timerState.value.copy(kind = kind, elapsedMs = 0L)
    }

    fun setTargetMinutes(minutes: Int) {
        if (_timerState.value.runState != TimerRunState.IDLE) {
            showToast("计时进行中，请先重置")
            return
        }
        _timerState.value = _timerState.value.copy(targetMinutes = minutes.coerceIn(1, 600))
    }

    fun setTimerTaskTitle(title: String) {
        _timerState.value = _timerState.value.copy(taskTitle = title)
    }

    fun setTimerCategory(category: String) {
        _timerState.value = _timerState.value.copy(category = category)
    }

    fun startOrResumeTimer() {
        val cur = _timerState.value
        if (cur.runState == TimerRunState.RUNNING) return
        if (cur.runState == TimerRunState.IDLE) {
            accumulatedMs = 0L
            sessionStartClockMs = System.currentTimeMillis()
        }
        startedAtRealtimeMs = System.currentTimeMillis()
        _timerState.value = cur.copy(runState = TimerRunState.RUNNING)

        timerJob?.cancel()
        timerJob = viewModelScope.launch {
            while (true) {
                val now = System.currentTimeMillis()
                val totalElapsed = accumulatedMs + (now - startedAtRealtimeMs)
                val latest = _timerState.value
                if (latest.kind == TimerKind.COUNTDOWN && totalElapsed >= latest.targetMinutes * 60_000L) {
                    finishTimerSession(autoCompleted = true, totalElapsedMs = totalElapsed)
                    break
                } else {
                    _timerState.value = latest.copy(elapsedMs = totalElapsed)
                }
                delay(200L)
            }
        }
    }

    fun pauseTimer() {
        val cur = _timerState.value
        if (cur.runState != TimerRunState.RUNNING) return
        timerJob?.cancel()
        accumulatedMs += (System.currentTimeMillis() - startedAtRealtimeMs)
        _timerState.value = cur.copy(runState = TimerRunState.PAUSED, elapsedMs = accumulatedMs)
    }

    fun resetTimer() {
        timerJob?.cancel()
        accumulatedMs = 0L
        startedAtRealtimeMs = 0L
        sessionStartClockMs = 0L
        _timerState.value = _timerState.value.copy(
            runState = TimerRunState.IDLE,
            elapsedMs = 0L
        )
    }

    fun completeTimerManually() {
        val cur = _timerState.value
        val totalElapsed = if (cur.runState == TimerRunState.RUNNING) {
            accumulatedMs + (System.currentTimeMillis() - startedAtRealtimeMs)
        } else {
            accumulatedMs
        }
        finishTimerSession(autoCompleted = false, totalElapsedMs = totalElapsed)
    }

    private fun finishTimerSession(autoCompleted: Boolean, totalElapsedMs: Long) {
        timerJob?.cancel()
        val cur = _timerState.value
        val minutes = if (autoCompleted) {
            cur.targetMinutes
        } else {
            max(1, (totalElapsedMs / 60_000.0).roundToInt())
        }
        val title = cur.taskTitle.trim().ifEmpty { "${cur.category}专注" }
        val today = LocalDate.now()
        val startMs = if (sessionStartClockMs > 0L) sessionStartClockMs else System.currentTimeMillis()

        viewModelScope.launch {
            dao.insertFocus(
                FocusSessionEntity(
                    dateEpochDay = today.toEpochDay(),
                    startTimeMillis = startMs,
                    durationMinutes = minutes,
                    taskTitle = title,
                    category = cur.category,
                    note = ""
                )
            )
            accumulatedMs = 0L
            startedAtRealtimeMs = 0L
            sessionStartClockMs = 0L
            _timerState.value = cur.copy(
                runState = TimerRunState.IDLE,
                elapsedMs = 0L,
                taskTitle = ""
            )
            selectedDate.value = today
            showToast(if (autoCompleted) "倒计时完成，已记录 ${minutes} 分钟" else "已记录专注 ${minutes} 分钟")
        }
    }

    // ==================== Manual Focus & Journal CRUD ====================
    fun saveManualFocus(
        existing: FocusSessionEntity?,
        taskTitle: String,
        category: String,
        startHour: Int,
        startMinute: Int,
        durationMinutes: Int,
        note: String
    ) {
        val cleanTitle = taskTitle.trim()
        if (cleanTitle.isEmpty()) {
            showToast("请输入专注事项")
            return
        }
        val clampedDuration = durationMinutes.coerceIn(1, 1440)
        val date = selectedDate.value
        val startMillis = date
            .atTime(LocalTime.of(startHour.coerceIn(0, 23), startMinute.coerceIn(0, 59)))
            .atZone(zoneId)
            .toInstant()
            .toEpochMilli()

        viewModelScope.launch {
            if (existing != null) {
                dao.updateFocus(
                    existing.copy(
                        taskTitle = cleanTitle,
                        category = category,
                        startTimeMillis = startMillis,
                        durationMinutes = clampedDuration,
                        note = note.trim()
                    )
                )
                showToast("专注记录已更新")
            } else {
                dao.insertFocus(
                    FocusSessionEntity(
                        dateEpochDay = date.toEpochDay(),
                        startTimeMillis = startMillis,
                        durationMinutes = clampedDuration,
                        taskTitle = cleanTitle,
                        category = category,
                        note = note.trim()
                    )
                )
                showToast("已补录 ${formatDuration(clampedDuration)}")
            }
        }
    }

    fun deleteFocus(session: FocusSessionEntity) {
        viewModelScope.launch {
            dao.deleteFocus(session)
            showToast("已删除专注记录")
        }
    }

    fun saveJournal(
        existing: JournalEntryEntity?,
        mood: String,
        title: String,
        content: String
    ) {
        val cleanContent = content.trim()
        if (cleanContent.isEmpty()) {
            showToast("日记正文不能为空")
            return
        }
        val date = selectedDate.value
        viewModelScope.launch {
            if (existing != null) {
                dao.updateJournal(
                    existing.copy(
                        mood = mood,
                        title = title.trim(),
                        content = cleanContent
                    )
                )
                showToast("日记已更新")
            } else {
                dao.insertJournal(
                    JournalEntryEntity(
                        dateEpochDay = date.toEpochDay(),
                        createdAtMillis = System.currentTimeMillis(),
                        mood = mood,
                        title = title.trim(),
                        content = cleanContent
                    )
                )
                showToast("日记已保存")
            }
        }
    }

    fun deleteJournal(entry: JournalEntryEntity) {
        viewModelScope.launch {
            dao.deleteJournal(entry)
            showToast("已删除日记")
        }
    }

    // ==================== Summary Period Navigation & Aggregation ====================
    fun setSummaryPeriod(period: PeriodType) {
        summaryPeriod.value = period
    }

    fun shiftSummaryPeriod(delta: Long) {
        val cur = summaryRefDate.value
        summaryRefDate.value = when (summaryPeriod.value) {
            PeriodType.DAILY -> cur.plusDays(delta)
            PeriodType.WEEKLY -> cur.plusWeeks(delta)
            PeriodType.MONTHLY -> cur.plusMonths(delta)
        }
    }

    fun resetSummaryToCurrent() {
        summaryRefDate.value = LocalDate.now()
    }

    fun jumpToDaySummary(date: LocalDate) {
        summaryPeriod.value = PeriodType.DAILY
        summaryRefDate.value = date
    }

    fun setSummaryFocusViewMode(mode: SummaryFocusViewMode) {
        summaryFocusViewMode.value = mode
    }

    private data class PeriodRange(
        val periodType: PeriodType,
        val start: LocalDate,
        val end: LocalDate,
        val title: String,
        val subtitle: String,
        val daysCount: Int
    )

    private fun computePeriodRange(period: PeriodType, ref: LocalDate): PeriodRange {
        val dotFmt = DateTimeFormatter.ofPattern("yyyy.MM.dd")
        val shortFmt = DateTimeFormatter.ofPattern("MM.dd")
        return when (period) {
            PeriodType.DAILY -> PeriodRange(
                periodType = period,
                start = ref,
                end = ref,
                title = "${ref.format(dotFmt)} ${weekdayLabel(ref.dayOfWeek)}",
                subtitle = ref.toString(),
                daysCount = 1
            )
            PeriodType.WEEKLY -> {
                val monday = ref.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                val sunday = monday.plusDays(6)
                val weekNum = monday.get(WeekFields.ISO.weekOfWeekBasedYear())
                val weekYear = monday.get(WeekFields.ISO.weekBasedYear())
                PeriodRange(
                    periodType = period,
                    start = monday,
                    end = sunday,
                    title = "${weekYear}年第${weekNum}周",
                    subtitle = "${monday.format(shortFmt)} - ${sunday.format(shortFmt)}",
                    daysCount = 7
                )
            }
            PeriodType.MONTHLY -> {
                val ym = YearMonth.from(ref)
                val first = ym.atDay(1)
                val last = ym.atEndOfMonth()
                PeriodRange(
                    periodType = period,
                    start = first,
                    end = last,
                    title = "${ym.year}年${ym.monthValue}月",
                    subtitle = "$first ~ $last",
                    daysCount = ym.lengthOfMonth()
                )
            }
        }
    }

    private fun buildPeriodSummary(
        range: PeriodRange,
        sessions: List<FocusSessionEntity>,
        journals: List<JournalEntryEntity>
    ): PeriodSummaryUiState {
        val totalMinutes = sessions.sumOf { it.durationMinutes }
        val sessionCount = sessions.size
        val avgSession = if (sessionCount > 0) (totalMinutes.toFloat() / sessionCount).roundToInt() else 0
        val activeFocusDays = sessions.map { it.dateEpochDay }.distinct().size
        val longest = sessions.maxOfOrNull { it.durationMinutes } ?: 0
        val uniqueCats = sessions.map { it.category }.distinct().size
        val journalWords = journals.sumOf { countWords(it.content) }

        val categoryStats = sessions
            .groupBy { it.category }
            .map { (cat, list) ->
                val mins = list.sumOf { it.durationMinutes }
                val pct = if (totalMinutes > 0) ((mins.toFloat() / totalMinutes) * 100).roundToInt() else 0
                CategoryStat(cat, mins, pct)
            }
            .sortedByDescending { it.minutes }

        val groupedTasks = sessions
            .groupBy { it.taskTitle to it.category }
            .map { (key, list) ->
                GroupedTaskStat(
                    taskTitle = key.first,
                    category = key.second,
                    count = list.size,
                    totalMinutes = list.sumOf { it.durationMinutes }
                )
            }
            .sortedByDescending { it.totalMinutes }

        val hourlyMinutes = MutableList(24) { 0 }
        if (range.periodType == PeriodType.DAILY) {
            sessions.forEach { s ->
                val time = Instant.ofEpochMilli(s.startTimeMillis).atZone(zoneId).toLocalTime()
                var rem = s.durationMinutes
                var curHour = time.hour
                val firstAvail = 60 - time.minute
                while (rem > 0 && curHour < 24) {
                    val take = minOf(rem, if (curHour == time.hour) firstAvail else 60)
                    hourlyMinutes[curHour] += take
                    rem -= take
                    curHour++
                }
            }
        }

        val minutesByDay = sessions.groupBy { it.dateEpochDay }
            .mapValues { (_, list) -> list.sumOf { it.durationMinutes } }
        val journalDays = journals.map { it.dateEpochDay }.toSet()

        val weeklyBars = if (range.periodType == PeriodType.WEEKLY) {
            (0L..6L).map { offset ->
                val d = range.start.plusDays(offset)
                val epoch = d.toEpochDay()
                DayBarStat(
                    date = d,
                    label = shortWeekdayLabel(d.dayOfWeek),
                    minutes = minutesByDay[epoch] ?: 0,
                    hasJournal = journalDays.contains(epoch)
                )
            }
        } else emptyList()

        val monthlyCells = if (range.periodType == PeriodType.MONTHLY) {
            val today = LocalDate.now()
            val offset = range.start.dayOfWeek.value - 1 // Monday=0 .. Sunday=6
            val cells = mutableListOf<MonthCellStat>()
            repeat(offset) {
                cells.add(MonthCellStat(date = null, minutes = 0, hasJournal = false, isToday = false))
            }
            for (day in 1..range.daysCount) {
                val d = range.start.withDayOfMonth(day)
                val epoch = d.toEpochDay()
                cells.add(
                    MonthCellStat(
                        date = d,
                        minutes = minutesByDay[epoch] ?: 0,
                        hasJournal = journalDays.contains(epoch),
                        isToday = d == today
                    )
                )
            }
            cells
        } else emptyList()

        return PeriodSummaryUiState(
            periodType = range.periodType,
            title = range.title,
            subtitle = range.subtitle,
            daysCount = range.daysCount,
            totalMinutes = totalMinutes,
            sessionCount = sessionCount,
            avgSessionMinutes = avgSession,
            activeFocusDays = activeFocusDays,
            longestSessionMinutes = longest,
            uniqueCategoryCount = uniqueCats,
            journalCount = journals.size,
            journalWordCount = journalWords,
            categoryStats = categoryStats,
            hourlyMinutes = hourlyMinutes,
            weeklyBars = weeklyBars,
            monthlyCells = monthlyCells,
            sessions = sessions,
            groupedTasks = groupedTasks,
            journals = journals
        )
    }

    fun buildMarkdownSummary(): String {
        val s = summaryState.value
        val lines = mutableListOf<String>()
        lines.add("# MONO ${s.periodType.label} · ${s.title}")
        if (s.subtitle != s.title) lines.add("周期：${s.subtitle}")
        lines.add("")
        lines.add("## 一、数据统计")
        lines.add("- 总专注时长：${formatDuration(s.totalMinutes)}（共 ${s.totalMinutes} 分钟）")
        lines.add("- 专注次数：${s.sessionCount} 次")
        if (s.periodType != PeriodType.DAILY) {
            val dailyAvg = (s.totalMinutes.toFloat() / s.daysCount).roundToInt()
            lines.add("- 专注天数：${s.activeFocusDays}/${s.daysCount} 天（日均 ${formatDuration(dailyAvg)}）")
        }
        lines.add("- 日记篇数：${s.journalCount} 篇（共 ${s.journalWordCount} 字）")

        if (s.categoryStats.isNotEmpty()) {
            lines.add("")
            lines.add("## 二、分类占比")
            s.categoryStats.forEach { cat ->
                lines.add("- #${cat.category}：${formatDuration(cat.minutes)} (${cat.percent}%)")
            }
        }

        lines.add("")
        lines.add("## 三、做过的事（专注清单）")
        if (s.sessions.isEmpty()) {
            lines.add("（无记录）")
        } else {
            s.sessions.forEach { item ->
                val date = LocalDate.ofEpochDay(item.dateEpochDay)
                val timeRange = formatTimeRange(item.startTimeMillis, item.durationMinutes)
                val note = if (item.note.isNotBlank()) " — ${item.note}" else ""
                lines.add("- [$date $timeRange] ${item.taskTitle} (#${item.category}) · ${formatDuration(item.durationMinutes)}$note")
            }
        }

        lines.add("")
        lines.add("## 四、日记汇总")
        if (s.journals.isEmpty()) {
            lines.add("（无日记）")
        } else {
            s.journals.forEach { j ->
                val date = LocalDate.ofEpochDay(j.dateEpochDay)
                val time = formatTime(j.createdAtMillis)
                val moodLabel = MOOD_OPTIONS.firstOrNull { it.id == j.mood }?.label ?: "✦ 平静"
                val titleStr = if (j.title.isNotBlank()) "「${j.title}」" else ""
                lines.add("### $date $time $moodLabel $titleStr")
                lines.add(j.content)
                lines.add("")
            }
        }
        return lines.joinToString("\n")
    }

    fun seedSampleData() {
        val today = LocalDate.now()
        viewModelScope.launch {
            val samples = listOf(
                Triple(today, "阅读《设计心理学》第3章", 45 to "阅读"),
                Triple(today, "整理周报与任务清单", 60 to "工作"),
                Triple(today.minusDays(1), "英语听力与单词复习", 50 to "学习"),
                Triple(today.minusDays(2), "界面草图与排版优化", 90 to "工作"),
                Triple(today.minusDays(4), "慢跑 5 公里", 35 to "运动")
            )
            samples.forEachIndexed { idx, (date, title, meta) ->
                val millis = date.atTime(9 + idx, 15).atZone(zoneId).toInstant().toEpochMilli()
                dao.insertFocus(
                    FocusSessionEntity(
                        dateEpochDay = date.toEpochDay(),
                        startTimeMillis = millis,
                        durationMinutes = meta.first,
                        taskTitle = title,
                        category = meta.second
                    )
                )
            }
            dao.insertJournal(
                JournalEntryEntity(
                    dateEpochDay = today.toEpochDay(),
                    createdAtMillis = System.currentTimeMillis(),
                    mood = "focused",
                    title = "保持简单与专注",
                    content = "今天用极简方式记录了专注与日记，少了干扰，多了一份平静。"
                )
            )
            showToast("已生成示例数据")
        }
    }

    companion object {
        fun formatDuration(minutes: Int): String {
            val safe = max(0, minutes)
            val h = safe / 60
            val m = safe % 60
            return when {
                h == 0 -> "${m}m"
                m == 0 -> "${h}h"
                else -> "${h}h ${m}m"
            }
        }

        fun formatClock(totalSeconds: Long): String {
            val sec = max(0L, totalSeconds)
            val h = sec / 3600
            val m = (sec % 3600) / 60
            val s = sec % 60
            return if (h > 0) {
                "%02d:%02d:%02d".format(h, m, s)
            } else {
                "%02d:%02d".format(m, s)
            }
        }

        fun countWords(text: String): Int = text.replace(Regex("\\s+"), "").length

        fun weekdayLabel(dow: DayOfWeek): String = when (dow) {
            DayOfWeek.MONDAY -> "周一"
            DayOfWeek.TUESDAY -> "周二"
            DayOfWeek.WEDNESDAY -> "周三"
            DayOfWeek.THURSDAY -> "周四"
            DayOfWeek.FRIDAY -> "周五"
            DayOfWeek.SATURDAY -> "周六"
            DayOfWeek.SUNDAY -> "周日"
        }

        fun shortWeekdayLabel(dow: DayOfWeek): String = when (dow) {
            DayOfWeek.MONDAY -> "一"
            DayOfWeek.TUESDAY -> "二"
            DayOfWeek.WEDNESDAY -> "三"
            DayOfWeek.THURSDAY -> "四"
            DayOfWeek.FRIDAY -> "五"
            DayOfWeek.SATURDAY -> "六"
            DayOfWeek.SUNDAY -> "日"
        }

        fun formatTime(millis: Long): String {
            val t = Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).toLocalTime()
            return "%02d:%02d".format(t.hour, t.minute)
        }

        fun formatTimeRange(startMillis: Long, durationMinutes: Int): String {
            val start = Instant.ofEpochMilli(startMillis).atZone(ZoneId.systemDefault()).toLocalTime()
            val end = start.plusMinutes(durationMinutes.toLong())
            return "%02d:%02d-%02d:%02d".format(start.hour, start.minute, end.hour, end.minute)
        }
    }
}
