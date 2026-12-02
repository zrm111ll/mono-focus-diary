package com.mono.focusdiary

import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.mono.focusdiary.data.AppTab
import com.mono.focusdiary.ui.MonoViewModel
import com.mono.focusdiary.ui.screens.FocusScreen
import com.mono.focusdiary.ui.screens.JournalScreen
import com.mono.focusdiary.ui.screens.SummaryScreen
import com.mono.focusdiary.ui.theme.LocalMonoColors
import com.mono.focusdiary.ui.theme.MonoTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val vm: MonoViewModel = viewModel()
            val isDark by vm.darkTheme.collectAsState()
            MonoTheme(darkTheme = isDark) {
                MonoAppShell(vm = vm, isDark = isDark)
            }
        }
    }
}

@Composable
private fun MonoAppShell(vm: MonoViewModel, isDark: Boolean) {
    val colors = LocalMonoColors.current
    val activeTab by vm.activeTab.collectAsState()
    val toastMsg by vm.toastMessage.collectAsState()
    val context = LocalContext.current

    LaunchedEffect(toastMsg) {
        val msg = toastMsg
        if (!msg.isNullOrBlank()) {
            Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
            vm.clearToast()
        }
    }

    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .safeDrawingPadding(),
        containerColor = colors.bg,
        topBar = {
            Column(modifier = Modifier.fillMaxWidth().background(colors.bg)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("■", color = colors.fg, fontSize = 18.sp)
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            Text(
                                text = "MONO",
                                color = colors.fg,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace,
                                letterSpacing = 2.sp
                            )
                            Text("专注与日记", color = colors.fgMuted, fontSize = 11.sp)
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .border(1.dp, colors.border, RoundedCornerShape(2.dp))
                                .clickable { vm.seedSampleData() },
                            contentAlignment = Alignment.Center
                        ) {
                            Text("+", color = colors.fg, fontSize = 16.sp, fontFamily = FontFamily.Monospace)
                        }
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .border(1.dp, colors.border, RoundedCornerShape(2.dp))
                                .clickable { vm.toggleTheme() },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(if (isDark) "○" else "●", color = colors.fg, fontSize = 16.sp)
                        }
                    }
                }
                HorizontalDivider(color = colors.borderStrong)
            }
        },
        bottomBar = {
            Column(modifier = Modifier.fillMaxWidth().background(colors.bg)) {
                HorizontalDivider(color = colors.borderStrong)
                Row(modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
                    AppTab.entries.forEachIndexed { idx, tab ->
                        val selected = activeTab == tab
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .background(if (selected) colors.invertedBg else colors.bg)
                                .clickable { vm.selectTab(tab) }
                                .padding(vertical = 10.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(
                                text = tab.glyph,
                                color = if (selected) colors.invertedFg else colors.fgMuted,
                                fontSize = 16.sp
                            )
                            Text(
                                text = tab.label,
                                color = if (selected) colors.invertedFg else colors.fgMuted,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        if (idx < AppTab.entries.lastIndex) {
                            Box(
                                modifier = Modifier
                                    .width(1.dp)
                                    .fillMaxHeight()
                                    .background(colors.border)
                            )
                        }
                    }
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            when (activeTab) {
                AppTab.FOCUS -> FocusScreen(vm)
                AppTab.JOURNAL -> JournalScreen(vm)
                AppTab.SUMMARY -> SummaryScreen(vm)
            }
        }
    }
}
