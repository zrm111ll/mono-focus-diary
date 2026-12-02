package com.mono.focusdiary.data

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "focus_sessions")
data class FocusSessionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dateEpochDay: Long,
    val startTimeMillis: Long,
    val durationMinutes: Int,
    val taskTitle: String,
    val category: String,
    val note: String = ""
)

@Entity(tableName = "journal_entries")
data class JournalEntryEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dateEpochDay: Long,
    val createdAtMillis: Long,
    val mood: String,
    val title: String,
    val content: String
)

enum class AppTab(val label: String, val glyph: String) {
    FOCUS("专注", "◷"),
    JOURNAL("日记", "✎"),
    SUMMARY("总结", "▤")
}

enum class PeriodType(val label: String) {
    DAILY("每日总结"),
    WEEKLY("每周总结"),
    MONTHLY("每月总结")
}

enum class TimerKind(val label: String) {
    COUNTDOWN("倒计时"),
    STOPWATCH("正计时")
}

enum class FocusInputMode(val label: String) {
    TIMER("实时计时"),
    MANUAL("手动补录")
}

enum class SummaryFocusViewMode(val label: String) {
    CHRONOLOGICAL("按时间"),
    GROUPED("按事项")
}

enum class TimerRunState {
    IDLE,
    RUNNING,
    PAUSED
}

data class MoodOption(
    val id: String,
    val label: String
)

val DEFAULT_CATEGORIES = listOf("工作", "学习", "阅读", "写作", "运动", "其他")

val MOOD_OPTIONS = listOf(
    MoodOption("sunny", "○ 晴朗"),
    MoodOption("cloudy", "◐ 多云"),
    MoodOption("rain", "● 雨天"),
    MoodOption("calm", "✦ 平静"),
    MoodOption("focused", "◆ 充实"),
    MoodOption("thinking", "▲ 思考")
)
