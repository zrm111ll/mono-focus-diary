package com.mono.focusdiary.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Immutable
data class MonoColors(
    val bg: Color,
    val surface: Color,
    val surfaceAlt: Color,
    val fg: Color,
    val fgSecondary: Color,
    val fgMuted: Color,
    val border: Color,
    val borderStrong: Color,
    val invertedBg: Color,
    val invertedFg: Color,
    val heat1: Color,
    val heat2: Color,
    val heat3: Color,
    val heat4: Color,
    val heat4Fg: Color
)

val LightMonoColors = MonoColors(
    bg = Color(0xFFFFFFFF),
    surface = Color(0xFFFAFAFA),
    surfaceAlt = Color(0xFFF2F2F2),
    fg = Color(0xFF000000),
    fgSecondary = Color(0xFF555555),
    fgMuted = Color(0xFF888888),
    border = Color(0xFFE0E0E0),
    borderStrong = Color(0xFF000000),
    invertedBg = Color(0xFF000000),
    invertedFg = Color(0xFFFFFFFF),
    heat1 = Color(0xFFE5E5E5),
    heat2 = Color(0xFFB8B8B8),
    heat3 = Color(0xFF6E6E6E),
    heat4 = Color(0xFF000000),
    heat4Fg = Color(0xFFFFFFFF)
)

val DarkMonoColors = MonoColors(
    bg = Color(0xFF000000),
    surface = Color(0xFF0A0A0A),
    surfaceAlt = Color(0xFF161616),
    fg = Color(0xFFFFFFFF),
    fgSecondary = Color(0xFFAAAAAA),
    fgMuted = Color(0xFF666666),
    border = Color(0xFF262626),
    borderStrong = Color(0xFFFFFFFF),
    invertedBg = Color(0xFFFFFFFF),
    invertedFg = Color(0xFF000000),
    heat1 = Color(0xFF1C1C1C),
    heat2 = Color(0xFF4A4A4A),
    heat3 = Color(0xFF999999),
    heat4 = Color(0xFFFFFFFF),
    heat4Fg = Color(0xFF000000)
)

val LocalMonoColors = staticCompositionLocalOf { LightMonoColors }

private val MonoTypography = Typography(
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 14.sp,
        letterSpacing = 0.5.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontSize = 14.sp,
        lineHeight = 21.sp
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp
    )
)

private val MonoShapes = Shapes(
    extraSmall = RoundedCornerShape(2.dp),
    small = RoundedCornerShape(2.dp),
    medium = RoundedCornerShape(2.dp),
    large = RoundedCornerShape(2.dp)
)

@Composable
fun MonoTheme(
    darkTheme: Boolean,
    content: @Composable () -> Unit
) {
    val mono = if (darkTheme) DarkMonoColors else LightMonoColors
    val m3Colors = if (darkTheme) {
        darkColorScheme(
            primary = mono.invertedBg,
            onPrimary = mono.invertedFg,
            background = mono.bg,
            onBackground = mono.fg,
            surface = mono.surface,
            onSurface = mono.fg,
            outline = mono.borderStrong
        )
    } else {
        lightColorScheme(
            primary = mono.invertedBg,
            onPrimary = mono.invertedFg,
            background = mono.bg,
            onBackground = mono.fg,
            surface = mono.surface,
            onSurface = mono.fg,
            outline = mono.borderStrong
        )
    }

    CompositionLocalProvider(LocalMonoColors provides mono) {
        MaterialTheme(
            colorScheme = m3Colors,
            typography = MonoTypography,
            shapes = MonoShapes,
            content = content
        )
    }
}
