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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mono.focusdiary.data.JournalEntryEntity
import com.mono.focusdiary.data.MOOD_OPTIONS
import com.mono.focusdiary.ui.MonoViewModel
import com.mono.focusdiary.ui.components.MonoButton
import com.mono.focusdiary.ui.components.MonoCard
import com.mono.focusdiary.ui.components.MonoDateBar
import com.mono.focusdiary.ui.theme.LocalMonoColors
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun JournalScreen(vm: MonoViewModel) {
    val colors = LocalMonoColors.current
    val selectedDate by vm.selectedDate.collectAsState()
    val entries by vm.dayJournalEntries.collectAsState()

    var editingEntry by remember { mutableStateOf<JournalEntryEntity?>(null) }
    var mood by remember { mutableStateOf("calm") }
    var title by remember { mutableStateOf("") }
    var content by remember { mutableStateOf("") }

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

        MonoCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = if (editingEntry != null) "编辑日记" else "记录今日",
                    color = colors.fg,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold
                )
                if (editingEntry != null) {
                    Text(
                        text = "取消编辑",
                        color = colors.fg,
                        fontSize = 12.sp,
                        modifier = Modifier.clickable {
                            editingEntry = null
                            title = ""
                            content = ""
                        }
                    )
                }
            }

            Text("状态 / 天气", color = colors.fgSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                MOOD_OPTIONS.forEach { m ->
                    val active = mood == m.id
                    Box(
                        modifier = Modifier
                            .border(1.dp, if (active) colors.borderStrong else colors.border, RoundedCornerShape(2.dp))
                            .background(if (active) colors.invertedBg else colors.bg)
                            .clickable { mood = m.id }
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    ) {
                        Text(
                            text = m.label,
                            color = if (active) colors.invertedFg else colors.fgSecondary,
                            fontSize = 12.sp
                        )
                    }
                }
            }

            MonoTextField(
                label = "标题（选填）",
                value = title,
                placeholder = "给这篇日记起个简短标题...",
                onValueChange = { title = it }
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("正文", color = colors.fgSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    text = "${MonoViewModel.countWords(content)} 字",
                    color = colors.fgMuted,
                    fontSize = 12.sp,
                    fontFamily = FontFamily.Monospace
                )
            }

            MonoTextField(
                label = "",
                value = content,
                placeholder = "写下今天做过的事、思考或片段记录...",
                onValueChange = { content = it },
                singleLine = false,
                minHeightDp = 140
            )

            MonoButton(
                text = if (editingEntry != null) "更新日记" else "保存日记",
                filled = true,
                onClick = {
                    vm.saveJournal(
                        existing = editingEntry,
                        mood = mood,
                        title = title,
                        content = content
                    )
                    if (content.isNotBlank()) {
                        editingEntry = null
                        title = ""
                        content = ""
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("当日日记", color = colors.fg, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            Text(
                text = "${entries.size} 篇",
                color = colors.fgSecondary,
                fontSize = 12.sp,
                fontFamily = FontFamily.Monospace
            )
        }
        HorizontalDivider(color = colors.border)

        if (entries.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, colors.border)
                    .padding(20.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("当天暂无日记 · 写下今天的记录吧", color = colors.fgMuted, fontSize = 12.sp)
            }
        } else {
            entries.forEach { entry ->
                val moodLabel = MOOD_OPTIONS.firstOrNull { it.id == entry.mood }?.label ?: "✦ 平静"
                val entryDate = Instant.ofEpochMilli(entry.createdAtMillis)
                    .atZone(ZoneId.systemDefault())
                    .toLocalDate()
                MonoCard(strongBorder = false) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                text = MonoViewModel.formatTime(entry.createdAtMillis),
                                color = colors.fgSecondary,
                                fontSize = 12.sp,
                                fontFamily = FontFamily.Monospace
                            )
                            Text(text = moodLabel, color = colors.fgSecondary, fontSize = 12.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = "编辑",
                                color = colors.fgSecondary,
                                fontSize = 11.sp,
                                modifier = Modifier
                                    .border(1.dp, colors.border)
                                    .clickable {
                                        editingEntry = entry
                                        mood = entry.mood
                                        title = entry.title
                                        content = entry.content
                                    }
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                            Text(
                                text = "删除",
                                color = colors.fgSecondary,
                                fontSize = 11.sp,
                                modifier = Modifier
                                    .border(1.dp, colors.border)
                                    .clickable { vm.deleteJournal(entry) }
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }

                    if (entry.title.isNotBlank()) {
                        Text(
                            text = entry.title,
                            color = colors.fg,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Text(
                        text = entry.content,
                        color = colors.fg,
                        fontSize = 13.sp,
                        lineHeight = 20.sp
                    )
                    HorizontalDivider(color = colors.border)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = entryDate.format(dateFormatter),
                            color = colors.fgMuted,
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
                }
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
    }
}
