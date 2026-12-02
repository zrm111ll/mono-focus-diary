package com.mono.focusdiary.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mono.focusdiary.data.MOOD_OPTIONS
import com.mono.focusdiary.data.PeriodType
import com.mono.focusdiary.data.SummaryFocusViewMode
import com.mono.focusdiary.ui.MonoViewModel
import com.mono.focusdiary.ui.components.MonoButton
import com.mono.focusdiary.ui.components.MonoCard
import com.mono.focusdiary.ui.components.MonoDateBar
import com.mono.focusdiary.ui.components.MonoSegmentedRow
import com.mono.focusdiary.ui.theme.LocalMonoColors
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import kotlin.math.max
import kotlin.math.roundToInt

@Composable
fun SummaryScreen(vm: MonoViewModel) {
    val colors = LocalMonoColors.current
    val period by vm.summaryPeriod.collectAsState()
    val summary by vm.summaryState.collectAsState()
    val focusViewMode by vm.summaryFocusViewMode.collectAsState()
    val clipboard = LocalClipboardManager.current
    val scrollState = rememberScrollState()
    val dateFmt = remember { DateTimeFormatter.ofPattern("yyyy.MM.dd") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        MonoSegmentedRow(
            items = PeriodType.entries,
            selected = period,
            labelOf = { it.label },
            onSelect = { vm.setSummaryPeriod(it) }
        )

        MonoDateBar(
            title = summary.title,
            subtitle = if (summary.subtitle != summary.title) summary.subtitle else null,
            todayLabel = "当前",
            onPrev = { vm.shiftSummaryPeriod(-1) },
            onNext = { vm.shiftSummaryPeriod(1) },
            onToday = { vm.resetSummaryToCurrent() }
        )

        // Stats 2x2 Grid
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StatBox(
                label = "总专注时长",
                value = MonoViewModel.formatDuration(summary.totalMinutes),
                sub = "共 ${summary.totalMinutes} 分钟",
                modifier = Modifier.weight(1f)
            )
            StatBox(
                label = "专注次数",
                value = "${summary.sessionCount}",
                sub = "单次均 ${MonoViewModel.formatDuration(summary.avgSessionMinutes)}",
                modifier = Modifier.weight(1f)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (summary.periodType == PeriodType.DAILY) {
                StatBox(
                    label = "最长单次",
                    value = MonoViewModel.formatDuration(summary.longestSessionMinutes),
                    sub = "涉及 ${summary.uniqueCategoryCount} 个标签",
                    modifier = Modifier.weight(1f)
                )
            } else {
                val dailyAvg = if (summary.daysCount > 0) {
                    (summary.totalMinutes.toFloat() / summary.daysCount).roundToInt()
                } else 0
                StatBox(
                    label = "专注天数",
                    value = "${summary.activeFocusDays}/${summary.daysCount}",
                    sub = "日均 ${MonoViewModel.formatDuration(dailyAvg)}",
                    modifier = Modifier.weight(1f)
                )
            }
            StatBox(
                label = "日记记录",
                value = "${summary.journalCount} 篇",
                sub = "共 ${summary.journalWordCount} 字",
                modifier = Modifier.weight(1f)
            )
        }

        // Category Distribution
        MonoCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("分类时长分布", color = colors.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                Text("按标签统计", color = colors.fgMuted, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
            }
            if (summary.categoryStats.isEmpty()) {
                Text("本周期暂无专注数据", color = colors.fgMuted, fontSize = 12.sp)
            } else {
                summary.categoryStats.forEach { cat ->
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("#${cat.category}", color = colors.fg, fontSize = 12.sp)
                            Text(
                                text = "${MonoViewModel.formatDuration(cat.minutes)} (${cat.percent}%)",
                                color = colors.fg,
                                fontSize = 12.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .border(1.dp, colors.border)
                                .background(colors.surfaceAlt)
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(cat.percent / 100f)
                                    .fillMaxHeight()
                                    .background(colors.fg)
                            )
                        }
                    }
                }
            }
        }

        // Trend Visualization
        MonoCard {
            when (summary.periodType) {
                PeriodType.DAILY -> {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("24小时专注分布", color = colors.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        Text("■ 有专注", color = colors.fgMuted, fontSize = 11.sp)
                    }
                    listOf(0..11, 12..23).forEach { range ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            range.forEach { hour ->
                                val mins = summary.hourlyMinutes.getOrElse(hour) { 0 }
                                val bg = when {
                                    mins >= 30 -> colors.invertedBg
                                    mins > 0 -> colors.surfaceAlt
                                    else -> colors.bg
                                }
                                val fg = if (mins >= 30) colors.invertedFg else colors.fg
                                Column(
                                    modifier = Modifier
                                        .weight(1f)
                                        .border(1.dp, if (mins > 0) colors.borderStrong else colors.border)
                                        .background(bg)
                                        .padding(vertical = 4.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Text(
                                        text = "%02d".format(hour),
                                        color = fg,
                                        fontSize = 9.sp,
                                        fontFamily = FontFamily.Monospace
                                    )
                                    Text(
                                        text = if (mins > 0) "${mins}m" else "-",
                                        color = fg,
                                        fontSize = 9.sp,
                                        fontFamily = FontFamily.Monospace
                                    )
                                }
                            }
                        }
                    }
                }
                PeriodType.WEEKLY -> {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("本周每日专注柱状图", color = colors.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        Text("● 当日有日记", color = colors.fgMuted, fontSize = 11.sp)
                    }
                    val maxMins = max(60, summary.weeklyBars.maxOfOrNull { it.minutes } ?: 60)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(130.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.Bottom
                    ) {
                        summary.weeklyBars.forEach { bar ->
                            val frac = (bar.minutes.toFloat() / maxMins.toFloat()).coerceIn(0.03f, 1f)
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxHeight()
                                    .clickable { vm.jumpToDaySummary(bar.date) },
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Bottom
                            ) {
                                Text(
                                    text = if (bar.minutes > 0) "${bar.minutes}" else "",
                                    color = colors.fgMuted,
                                    fontSize = 10.sp,
                                    fontFamily = FontFamily.Monospace
                                )
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .fillMaxWidth()
                                        .padding(horizontal = 4.dp),
                                    contentAlignment = Alignment.BottomCenter
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .fillMaxHeight(frac)
                                            .background(if (bar.minutes > 0) colors.fg else colors.border)
                                    )
                                }
                                HorizontalDivider(color = colors.borderStrong)
                                Spacer(modifier = Modifier.height(3.dp))
                                Text(text = bar.label, color = colors.fgSecondary, fontSize = 11.sp)
                                Text(
                                    text = if (bar.hasJournal) "●" else " ",
                                    color = colors.fg,
                                    fontSize = 8.sp
                                )
                            }
                        }
                    }
                }
                PeriodType.MONTHLY -> {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("本月专注与日记热力日历", color = colors.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        Text("• 有日记", color = colors.fgMuted, fontSize = 11.sp)
                    }
                    Row(modifier = Modifier.fillMaxWidth()) {
                        listOf("一", "二", "三", "四", "五", "六", "日").forEach { d ->
                            Text(
                                text = d,
                                color = colors.fgMuted,
                                fontSize = 11.sp,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                    summary.monthlyCells.chunked(7).forEach { weekRow ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            for (i in 0 until 7) {
                                val cell = weekRow.getOrNull(i)
                                if (cell?.date == null) {
                                    Spacer(modifier = Modifier.weight(1f).aspectRatio(1f))
                                } else {
                                    val bg = when {
                                        cell.minutes >= 120 -> colors.heat4
                                        cell.minutes >= 60 -> colors.heat3
                                        cell.minutes >= 30 -> colors.heat2
                                        cell.minutes > 0 -> colors.heat1
                                        else -> colors.bg
                                    }
                                    val fg = when {
                                        cell.minutes >= 120 -> colors.heat4Fg
                                        cell.minutes >= 60 -> colors.invertedFg
                                        else -> colors.fg
                                    }
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .aspectRatio(1f)
                                            .border(
                                                width = if (cell.isToday) 1.5.dp else 1.dp,
                                                color = if (cell.isToday || cell.minutes >= 120) colors.borderStrong else colors.border
                                            )
                                            .background(bg)
                                            .clickable { vm.jumpToDaySummary(cell.date) },
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            Text(
                                                text = "${cell.date.dayOfMonth}",
                                                color = fg,
                                                fontSize = 11.sp,
                                                fontFamily = FontFamily.Monospace
                                            )
                                            if (cell.hasJournal) {
                                                Text(text = "•", color = fg, fontSize = 8.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Completed Focus List
        MonoCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("做过的事（专注清单）", color = colors.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                Row(modifier = Modifier.border(1.dp, colors.border, RoundedCornerShape(2.dp))) {
                    SummaryFocusViewMode.entries.forEach { mode ->
                        val active = focusViewMode == mode
                        Box(
                            modifier = Modifier
                                .background(if (active) colors.invertedBg else colors.bg)
                                .clickable { vm.setSummaryFocusViewMode(mode) }
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = mode.label,
                                color = if (active) colors.invertedFg else colors.fgSecondary,
                                fontSize = 11.sp
                            )
                        }
                    }
                }
            }

            if (summary.sessions.isEmpty()) {
                Text("本周期暂无专注事项记录", color = colors.fgMuted, fontSize = 12.sp)
            } else if (focusViewMode == SummaryFocusViewMode.GROUPED) {
                summary.groupedTasks.forEachIndexed { idx, item ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(item.taskTitle, color = colors.fg, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                text = "#${item.category} · 完成 ${item.count} 次",
                                color = colors.fgMuted,
                                fontSize = 11.sp
                            )
                        }
                        Text(
                            text = MonoViewModel.formatDuration(item.totalMinutes),
                            color = colors.fg,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                    if (idx < summary.groupedTasks.lastIndex) HorizontalDivider(color = colors.border)
                }
            } else {
                summary.sessions.forEachIndexed { idx, item ->
                    val date = LocalDate.ofEpochDay(item.dateEpochDay)
                    val prefix = if (summary.periodType == PeriodType.DAILY) "" else "${date.format(dateFmt)} · "
                    val timeRange = MonoViewModel.formatTimeRange(item.startTimeMillis, item.durationMinutes)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(item.taskTitle, color = colors.fg, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                text = "$prefix$timeRange · #${item.category}" + if (item.note.isNotBlank()) " · ${item.note}" else "",
                                color = colors.fgMuted,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                        Text(
                            text = MonoViewModel.formatDuration(item.durationMinutes),
                            color = colors.fg,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                    if (idx < summary.sessions.lastIndex) HorizontalDivider(color = colors.border)
                }
            }
        }

        // Journal Compilation
        MonoCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("日记汇总", color = colors.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                Text(
                    text = "${summary.journals.size} 篇",
                    color = colors.fgMuted,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace
                )
            }
            if (summary.journals.isEmpty()) {
                Text("本周期暂无日记", color = colors.fgMuted, fontSize = 12.sp)
            } else {
                summary.journals.forEach { entry ->
                    val date = LocalDate.ofEpochDay(entry.dateEpochDay)
                    val moodLabel = MOOD_OPTIONS.firstOrNull { it.id == entry.mood }?.label ?: "✦ 平静"
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, colors.border)
                            .background(colors.surface)
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "${date.format(dateFmt)} ${MonoViewModel.weekdayLabel(date.dayOfWeek)} ${MonoViewModel.formatTime(entry.createdAtMillis)} $moodLabel",
                                color = colors.fgSecondary,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                            Text(
                                text = "${MonoViewModel.countWords(entry.content)} 字",
                                color = colors.fgMuted,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                        if (entry.title.isNotBlank()) {
                            Text(entry.title, color = colors.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        }
                        Text(entry.content, color = colors.fg, fontSize = 13.sp, lineHeight = 20.sp)
                    }
                }
            }
        }

        MonoButton(
            text = "复制本周期纯文本总结 (Markdown)",
            filled = false,
            onClick = {
                clipboard.setText(AnnotatedString(vm.buildMarkdownSummary()))
            },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(modifier = Modifier.height(8.dp))
    }
}

@Composable
private fun StatBox(
    label: String,
    value: String,
    sub: String,
    modifier: Modifier = Modifier
) {
    val colors = LocalMonoColors.current
    Column(
        modifier = modifier
            .border(1.dp, colors.borderStrong, RoundedCornerShape(2.dp))
            .background(colors.surface)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(label, color = colors.fgSecondary, fontSize = 11.sp)
        Text(value, color = colors.fg, fontSize = 20.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
        Text(sub, color = colors.fgMuted, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
    }
}
