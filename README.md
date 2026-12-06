# MONO · 专注与日记 (MONO Focus Diary)

[中文](#中文说明) | [English](#english)

---

<a id="中文说明"></a>

## 中文说明

一款极简黑白（Monochrome）风格的专注时长记录与日记应用。**严格不接入任何大模型 / AI 进行改写或摘要**，完全基于本地持久化数据，将每天做过的事项、专注时长与日记内容按 **每日 / 每周 / 每月** 维度进行纯数据统计与完整罗列。

### 核心功能

1. **专注（Focus）**
   - **实时计时**：支持倒计时（15m / 25m / 45m / 60m / 自定义）与正计时模式，采用时间戳差值计算以保证计时准确。
   - **手动补录**：支持补录过往或已完成事项，记录开始时间、持续时长、分类标签与备注，支持编辑与删除。
   - **当日专注清单**：按时间顺序展示当日所有专注记录及总时长、总次数统计。

2. **日记（Journal）**
   - 按日期浏览与撰写日记，支持单日记录多篇带时间戳的片段。
   - 提供纯黑白符号的状态/天气标签（`○ 晴朗`、`◐ 多云`、`● 雨天`、`✦ 平静`、`◆ 充实`、`▲ 思考`）与实时字数统计。

3. **总结（Summary：每日 / 每周 / 每月）**
   - **数据统计面板**：总专注时长、专注次数、单次均值、专注天数与日均时长（周/月）或最长单次（日）、日记篇数与总字数。
   - **Monochrome 可视化**：
     - 分类时长占比条形图
     - 每日：24 小时专注分布格
     - 每周：周一至周日柱状图（含当日日记圆点标记，点击可跳转当天）
     - 每月：黑白灰阶热力日历（含日记圆点标记，点击可跳转当天）
   - **完整罗列（无 AI 加工）**：
     - 「做过的事」支持 **按时间明细** 与 **按事项合并累计** 两种视图切换
     - 「日记汇总」完整按时间顺序展示该周期内的所有日记正文
   - **纯文本导出**：一键复制当前周期的 Markdown 文本总结；支持 JSON 全部数据的本地导出与导入备份。

4. **多语言支持（Multi-Language）**
   - 内置 **简体中文**、**繁體中文**、**English**、**日本語**、**한국어** 五种可选语言，首次启动自动匹配系统语言。
   - 点击顶部语言按钮（`简` / `繁` / `EN` / `日` / `한`）或在 `≡` 设置弹窗中即时切换，全面覆盖计时、日记、日/周/月总结、原生系统弹窗与 Markdown 导出格式。

### 下载安装包（预编译 Android APK）

前往 [GitHub Releases](https://github.com/zrm111ll/mono-focus-diary/releases/latest) 下载最新 `MONO-FocusDiary.apk`（支持 **Android 8.0+ / API 26+**），纯离线本地存储，无需任何云端账号。

### 目录结构

```text
.
├── web-app/                  # 离线优先的 Monochrome 移动 Web / PWA 应用（可直接在手机/浏览器运行）
│   ├── index.html
│   ├── styles.css
│   ├── i18n.js               # 多语言词典（简体中文 / 繁體中文 / English / 日本語 / 한국어）
│   ├── app.js
│   ├── manifest.json
│   └── sw.js
├── android-native/           # 原生 Android 项目（Kotlin + Jetpack Compose + Room SQLite）
│   ├── settings.gradle.kts
│   ├── build.gradle.kts
│   ├── gradle.properties
│   └── app/
└── android-apk/              # 轻量级 WebView 打包脚本与工程骨架（使用 Android SDK 命令行工具直接打 APK）
    ├── AndroidManifest.xml
    ├── build-apk.sh
    ├── assets/www/
    ├── res/
    └── src/com/mono/focusdiary/
```

### 运行与构建方式

#### 方式一：本地预览 / 安卓手机 PWA 安装（立即可用）
```bash
cd web-app
python3 -m http.server 8080
```
在浏览器访问 `http://localhost:8080` 即可体验完整应用（已内置示例数据，可在右上角 `≡` 菜单中清空或导入/导出）。在手机浏览器访问同一局域网地址并点击 **「添加到主屏幕」**，即可作为全屏离线 PWA 使用。

#### 方式二：原生 Android Studio 编译安装（Kotlin + Jetpack Compose + Room）
1. 使用 **Android Studio**（Ladybug / 2024.2+ 或更高版本，自带 JDK 17+ 与 Android SDK）打开 `android-native/` 目录。
2. 等待 Gradle Sync 完成依赖下载（Kotlin 2.0.21 + Jetpack Compose BOM + Room 2.6.1）。
3. 连接安卓真机或启动模拟器，点击 **Run** 编译安装原生 APK，或通过 **Build → Build APK(s)** 导出安装包。

#### 方式三：使用命令行脚本打包 WebView APK
在已安装 Android SDK (`build-tools/34.0.0`, `platforms/android-34`) 与 JDK 17 的环境下：
```bash
KEYSTORE_PASS="your-keystore-password" bash android-apk/build-apk.sh
```
可通过环境变量 `ANDROID_SDK_ROOT`、`JAVA_HOME`、`KEYSTORE_PATH`、`KEY_ALIAS`、`KEYSTORE_PASS`、`KEY_PASS` 自定义构建路径与签名凭据。

### 隐私声明与开源协议

- **100% 本地存储**：所有专注记录与日记均存储在设备本地，无任何网络请求或第三方统计。
- 本项目基于 [MIT License](LICENSE) 开源。

---

<a id="english"></a>

## English

A minimalist monochrome focus timer and local diary application. **Strictly zero LLM / AI rewriting or summarization**—all focus sessions, categories, and journal entries are stored locally and presented as raw, accurate **Daily / Weekly / Monthly** statistics and complete chronological archives.

### Key Features

1. **Focus Timer & Manual Logging**
   - **Real-time Timer**: Countdown presets (`15m`, `25m`, `45m`, `60m`, or custom) and stopwatch mode, calculated from timestamps for accuracy.
   - **Manual Backfill**: Log past or completed focus sessions with start time, duration, category tag, and notes; supports editing and deletion.
   - **Daily Focus Log**: Chronological list of all focus sessions for the day with total duration and session count.

2. **Journal**
   - Browse and write journal entries by date, supporting multiple timestamped notes per day.
   - Monochrome mood/weather symbols (`○ Clear`, `◐ Cloudy`, `● Rainy`, `✦ Calm`, `◆ Fulfilled`, `▲ Reflective`) with live character/word count.

3. **Summary (Daily / Weekly / Monthly)**
   - **Metrics Dashboard**: Total focus time, session count, average duration, active days & daily average (Weekly/Monthly) or longest session (Daily), plus journal count and total words.
   - **Monochrome Visualizations**:
     - Category breakdown bar chart
     - Daily: 24-hour focus grid
     - Weekly: Monday–Sunday bar chart (with journal indicator dots; tap to jump to that day)
     - Monthly: Grayscale heatmap calendar (with journal indicator dots; tap to jump to that day)
   - **Raw Data Archive (No AI Processing)**:
     - Switch between **Chronological Details** and **Grouped by Task** views
     - **Full Journal Archive** displaying all entries for the selected period in chronological order
   - **Plain-Text & Backup Export**: One-tap Markdown summary copy and full local JSON export/import backup.

4. **Multi-Language Support**
   - Built-in support for **简体中文**, **繁體中文**, **English**, **日本語**, and **한국어**, auto-detecting the device language on first launch.
   - Switch anytime via the header language button (`简` / `繁` / `EN` / `日` / `한`) or inside the `≡` Data & Backup modal—covering all UI views, native Android dialogs, and Markdown export headings.

### Download Prebuilt APK

Download the latest `MONO-FocusDiary.apk` from [GitHub Releases](https://github.com/zrm111ll/mono-focus-diary/releases/latest) (requires **Android 8.0+ / API 26+**). Completely offline with zero cloud accounts.

### Project Structure

```text
.
├── web-app/                  # Offline-first Monochrome mobile Web / PWA app
│   ├── index.html
│   ├── styles.css
│   ├── i18n.js               # Multi-language dictionary (zh-CN / zh-TW / en / ja / ko)
│   ├── app.js
│   ├── manifest.json
│   └── sw.js
├── android-native/           # Native Android app (Kotlin + Jetpack Compose + Room SQLite)
│   ├── settings.gradle.kts
│   ├── build.gradle.kts
│   ├── gradle.properties
│   └── app/
└── android-apk/              # Lightweight WebView APK builder using Android CLI build-tools
    ├── AndroidManifest.xml
    ├── build-apk.sh
    ├── assets/www/
    ├── res/
    └── src/com/mono/focusdiary/
```

### Run & Build

#### Option 1: Local Web Preview / Mobile PWA
```bash
cd web-app
python3 -m http.server 8080
```
Open `http://localhost:8080` in your browser (includes optional built-in sample data that can be cleared or exported/imported from the top-right `≡` menu). On mobile, use **Add to Home Screen** to install as a standalone offline PWA.

#### Option 2: Native Android App (Android Studio)
1. Open `android-native/` in **Android Studio** (Ladybug / 2024.2+ with JDK 17+).
2. Let Gradle Sync finish (`Kotlin 2.0.21`, `Jetpack Compose BOM`, `Room 2.6.1`).
3. Click **Run** on an Android device/emulator or export via **Build → Build APK(s)**.

#### Option 3: CLI WebView APK Script
With Android SDK (`build-tools/34.0.0`, `platforms/android-34`) and JDK 17 installed:
```bash
KEYSTORE_PASS="your-keystore-password" bash android-apk/build-apk.sh
```
You can customize paths and signing parameters via `ANDROID_SDK_ROOT`, `JAVA_HOME`, `KEYSTORE_PATH`, `KEY_ALIAS`, `KEYSTORE_PASS`, and `KEY_PASS`.

### Privacy & License

- **100% Local Persistence**: All focus logs and journal entries stay strictly on your device with no network calls or telemetry.
- Licensed under the [MIT License](LICENSE).
