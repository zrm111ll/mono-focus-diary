package com.mono.focusdiary.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mono.focusdiary.data.DEFAULT_CATEGORIES
import com.mono.focusdiary.data.FocusInputMode
import com.mono.focusdiary.data.FocusSessionEntity
import com.mono.focusdiary.data.TimerKind
import com.mono.focusdiary.data.TimerRunState
import com.mono.focusdiary.ui.MonoViewModel
import com.mono.focusdiary.ui.components.MonoButton
import com.mono.focusdiary.ui.components.MonoCard
import com.mono.focusdiary.ui.components.MonoDateBar
import com.mono.focusdiary.ui.components.MonoSegmentedRow
import com.mono.focusdiary.ui.theme.LocalMonoColors
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.ceil

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FocusScreen(vm: MonoViewModel) {
    val colors = LocalMonoColors.current
    val selectedDate by vm.selectedDate.collectAsState()
    val inputMode by vm.focusInputMode.collectAsState()
    val timerState by vm.timerState.collectAsState()
    val sessions by vm.dayFocusSessions.collectAsState()

    var editingSession by remember { mutableStateOf<FocusSessionEntity?>(null) }
    var manualTitle by remember { mutableStateOf("") }
    var manualCategory by remember { mutableStateOf("工作") }
    var manualHour by remember { mutableStateOf("09") }
    var manualMinute by remember { mutableStateOf("00") }
    var manualDuration by remember { mutableStateOf("45") }
    var manualNote by remember { mutableStateOf("") }

    val dateFormatter = remember { DateTimeFormatter.ofPattern("yyyy.MM.dd") }
    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        MonoDateBar(
            title = "${selectedDate.format(dateFormatter)} ${MonoViewModel.weekdayLabel(selectedDate.dayOfWeek)}",
            onPrev = { vm.shiftSelectedDate(-1) },
            onNext = { vm.shiftSelectedDate(1) },
            onToday = { vm.resetSelectedDateToToday() }
        )

        MonoSegmentedRow(
            items = FocusInputMode.entries,
            selected = inputMode,
            labelOf = { it.label },
            onSelect = { vm.setFocusInputMode(it) }
        )

        if (inputMode == FocusInputMode.TIMER) {
            MonoCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier.border(1.dp, colors.border, RoundedCornerShape(2.dp))
                    ) {
                        TimerKind.entries.forEach { kind ->
                            val active = timerState.kind == kind
                            Box(
                                modifier = Modifier
                                    .background(if (active) colors.invertedBg else colors.bg)
                                    .clickable { vm.setTimerKind(kind) }
                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                            ) {
                                Text(
                                    text = kind.label,
                                    color = if (active) colors.invertedFg else colors.fgSecondary,
                                    fontSize = 12.sp,
                                    fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                                )
                            }
                        }
                    }

                    Text(
                        text = timerState.runState.name,
                        color = colors.fgSecondary,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace,
                        modifier = Modifier
                            .border(1.dp, colors.border)
                            .padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }

                if (timerState.kind == TimerKind.COUNTDOWN) {
                    val presets = listOf(15, 25, 45, 60)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        presets.forEach { mins ->
                            val active = timerState.targetMinutes == mins
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .border(
                                        1.dp,
                                        if (active) colors.borderStrong else colors.border,
                                        RoundedCornerShape(2.dp)
                                    )
                                    .background(if (active) colors.invertedBg else colors.surface)
                                    .clickable { vm.setTargetMinutes(mins) }
                                    .padding(vertical = 6.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = "${mins}m",
                                    color = if (active) colors.invertedFg else colors.fg,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp,
                                    fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                                )
                            }
                        }
                    }
                }

                HorizontalDivider(color = colors.border)

                val targetMs = timerState.targetMinutes * 60_000L
                val displaySeconds = if (timerState.kind == TimerKind.COUNTDOWN) {
                    ceil(((targetMs - timerState.elapsedMs).coerceAtLeast(0L)) / 1000.0).toLong()
                } else {
                    timerState.elapsedMs / 1000L
                }
                val progressFraction = if (timerState.kind == TimerKind.COUNTDOWN && targetMs > 0) {
                    (timerState.elapsedMs.toFloat() / targetMs.toFloat()).coerceIn(0f, 1f)
                } else if (timerState.runState == TimerRunState.IDLE) {
                    0f
                } else {
                    ((timerState.elapsedMs / 1000f) % 60f) / 60f
                }

                Text(
                    text = MonoViewModel.formatClock(displaySeconds),
                    color = colors.fg,
                    fontSize = 44.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 8.dp)
                )

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(3.dp)
                        .background(colors.surfaceAlt)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(progressFraction)
                            .height(3.dp)
                            .background(colors.fg)
                    )
                }

                HorizontalDivider(color = colors.border)

                MonoTextField(
                    label = "专注事项",
                    value = timerState.taskTitle,
                    placeholder = "例如：阅读《设计心理学》、代码开发...",
                    onValueChange = { vm.setTimerTaskTitle(it) }
                )

                Text("分类标签", color = colors.fgSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    DEFAULT_CATEGORIES.forEach { cat ->
                        val active = timerState.category == cat
                        Box(
                            modifier = Modifier
                                .border(1.dp, if (active) colors.borderStrong else colors.border, RoundedCornerShape(2.dp))
                                .background(if (active) colors.invertedBg else colors.bg)
                                .clickable { vm.setTimerCategory(cat) }
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Text(
                                text = "#$cat",
                                color = if (active) colors.invertedFg else colors.fgSecondary,
                                fontSize = 12.sp,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    when (timerState.runState) {
                        TimerRunState.IDLE -> {
                            MonoButton(
                                text = "开始专注",
                                filled = true,
                                onClick = { vm.startOrResumeTimer() },
                                modifier = Modifier.weight(2f)
                            )
                            MonoButton(
                                text = "重置",
                                filled = false,
                                onClick = { vm.resetTimer() },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        TimerRunState.RUNNING -> {
                            MonoButton(
                                text = "暂停",
                                filled = false,
                                onClick = { vm.pauseTimer() },
                                modifier = Modifier.weight(1f)
                            )
                            MonoButton(
                                text = "完成并记录",
                                filled = true,
                                onClick = { vm.completeTimerManually() },
                                modifier = Modifier.weight(1.4f)
                            )
                        }
                        TimerRunState.PAUSED -> {
                            MonoButton(
                                text = "继续",
                                filled = true,
                                onClick = { vm.startOrResumeTimer() },
                                modifier = Modifier.weight(1f)
                            )
                            MonoButton(
                                text = "完成并记录",
                                filled = true,
                                onClick = { vm.completeTimerManually() },
                                modifier = Modifier.weight(1.2f)
                            )
                            MonoButton(
                                text = "重置",
                                filled = false,
                                onClick = { vm.resetTimer() },
                                modifier = Modifier.weight(0.8f)
                            )
                        }
                    }
                }
            }
        } else {
            MonoCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (editingSession != null) "编辑专注记录" else "手动补录专注",
                        color = colors.fg,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold
                    )
                    if (editingSession != null) {
                        Text(
                            text = "取消编辑",
                            color = colors.fg,
                            fontSize = 12.sp,
                            modifier = Modifier.clickable {
                                editingSession = null
                                manualTitle = ""
                                manualNote = ""
                            }
                        )
                    }
                }

                MonoTextField(
                    label = "专注事项",
                    value = manualTitle,
                    placeholder = "做了什么事？",
                    onValueChange = { manualTitle = it }
                )

                Text("分类标签", color = colors.fgSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    DEFAULT_CATEGORIES.forEach { cat ->
                        val active = manualCategory == cat
                        Box(
                            modifier = Modifier
                                .border(1.dp, if (active) colors.borderStrong else colors.border, RoundedCornerShape(2.dp))
                                .background(if (active) colors.invertedBg else colors.bg)
                                .clickable { manualCategory = cat }
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Text(
                                text = "#$cat",
                                color = if (active) colors.invertedFg else colors.fgSecondary,
                                fontSize = 12.sp
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    MonoTextField(
                        label = "开始小时(0-23)",
                        value = manualHour,
                        placeholder = "09",
                        keyboardType = KeyboardType.Number,
                        onValueChange = { manualHour = it.filter(Char::isDigit).take(2) },
                        modifier = Modifier.weight(1f)
                    )
                    MonoTextField(
                        label = "开始分钟(0-59)",
                        value = manualMinute,
                        placeholder = "00",
                        keyboardType = KeyboardType.Number,
                        onValueChange = { manualMinute = it.filter(Char::isDigit).take(2) },
                        modifier = Modifier.weight(1f)
                    )
                    MonoTextField(
                        label = "时长(分钟)",
                        value = manualDuration,
                        placeholder = "45",
                        keyboardType = KeyboardType.Number,
                        onValueChange = { manualDuration = it.filter(Char::isDigit).take(4) },
                        modifier = Modifier.weight(1f)
                    )
                }

                MonoTextField(
                    label = "备注（选填）",
                    value = manualNote,
                    placeholder = "简短补充产出或进度...",
                    onValueChange = { manualNote = it }
                )

                MonoButton(
                    text = if (editingSession != null) "更新专注记录" else "保存专注记录",
                    filled = true,
                    onClick = {
                        vm.saveManualFocus(
                            existing = editingSession,
                            taskTitle = manualTitle,
                            category = manualCategory,
                            startHour = manualHour.toIntOrNull() ?: 9,
                            startMinute = manualMinute.toIntOrNull() ?: 0,
                            durationMinutes = manualDuration.toIntOrNull() ?: 45,
                            note = manualNote
                        )
                        editingSession = null
                        manualTitle = ""
                        manualNote = ""
                    },
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        // Day Focus List Header
        val dayTotal = sessions.sumOf { it.durationMinutes }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("当日专注清单", color = colors.fg, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            Text(
                text = "${MonoViewModel.formatDuration(dayTotal)} · ${sessions.size}次",
                color = colors.fgSecondary,
                fontSize = 12.sp,
                fontFamily = FontFamily.Monospace
            )
        }
        HorizontalDivider(color = colors.border)

        if (sessions.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, colors.border)
                    .padding(20.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("当天暂无专注记录 · 开始计时或补录一笔", color = colors.fgMuted, fontSize = 12.sp)
            }
        } else {
            sessions.forEach { item ->
                MonoCard(strongBorder = false) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = MonoViewModel.formatTimeRange(item.startTimeMillis, item.durationMinutes),
                                    color = colors.fgMuted,
                                    fontSize = 11.sp,
                                    fontFamily = FontFamily.Monospace
                                )
                                Text(
                                    text = "#${item.category}",
                                    color = colors.fgSecondary,
                                    fontSize = 11.sp,
                                    modifier = Modifier
                                        .border(1.dp, colors.border)
                                        .padding(horizontal = 4.dp, vertical = 1.dp)
                                )
                            }
                            Text(
                                text = item.taskTitle,
                                color = colors.fg,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            if (item.note.isNotBlank()) {
                                Text(text = item.note, color = colors.fgSecondary, fontSize = 12.sp)
                            }
                        }

                        Column(
                            horizontalAlignment = Alignment.End,
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = MonoViewModel.formatDuration(item.durationMinutes),
                                color = colors.fg,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    text = "编辑",
                                    color = colors.fgSecondary,
                                    fontSize = 11.sp,
                                    modifier = Modifier
                                        .border(1.dp, colors.border)
                                        .clickable {
                                            editingSession = item
                                            manualTitle = item.taskTitle
                                            manualCategory = item.category
                                            val t = Instant.ofEpochMilli(item.startTimeMillis)
                                                .atZone(ZoneId.systemDefault())
                                                .toLocalTime()
                                            manualHour = "%02d".format(t.hour)
                                            manualMinute = "%02d".format(t.minute)
                                            manualDuration = item.durationMinutes.toString()
                                            manualNote = item.note
                                            vm.setFocusInputMode(FocusInputMode.MANUAL)
                                        }
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                                Text(
                                    text = "删除",
                                    color = colors.fgSecondary,
                                    fontSize = 11.sp,
                                    modifier = Modifier
                                        .border(1.dp, colors.border)
                                        .clickable { vm.deleteFocus(item) }
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
    }
}

@Composable
fun MonoTextField(
    label: String,
    value: String,
    placeholder: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    keyboardType: KeyboardType = KeyboardType.Text,
    singleLine: Boolean = true,
    minHeightDp: Int = 0
) {
    val colors = LocalMonoColors.current
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(text = label, color = colors.fgSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (minHeightDp > 0) Modifier.height(minHeightDp.dp) else Modifier)
                .border(1.dp, colors.border, RoundedCornerShape(2.dp))
                .background(colors.surface)
                .padding(horizontal = 10.dp, vertical = 9.dp)
        ) {
            if (value.isEmpty()) {
                Text(text = placeholder, color = colors.fgMuted, fontSize = 14.sp)
            }
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                singleLine = singleLine,
                keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
                textStyle = TextStyle(
                    color = colors.fg,
                    fontSize = 14.sp,
                    fontFamily = if (keyboardType == KeyboardType.Number) FontFamily.Monospace else FontFamily.SansSerif
                ),
                cursorBrush = SolidColor(colors.fg),
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}
