/* =========================================================
   MONO · 专注与日记
   Offline-First Monochrome Focus Tracker & Journal Engine
   ========================================================= */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    FOCUS: 'mono_focus_sessions_v1',
    JOURNALS: 'mono_journals_v1',
    TAGS: 'mono_custom_tags_v1',
    SETTINGS: 'mono_settings_v1',
    SEEDED: 'mono_seeded_v1'
  };

  const DEFAULT_TAGS = ['工作', '学习', '阅读', '写作', '运动', '其他'];
  const MOODS = [
    { id: 'sunny', label: '○ 晴朗' },
    { id: 'cloudy', label: '◐ 多云' },
    { id: 'rain', label: '● 雨天' },
    { id: 'calm', label: '✦ 平静' },
    { id: 'focused', label: '◆ 充实' },
    { id: 'thinking', label: '▲ 思考' }
  ];
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const WEEKDAYS_SHORT = ['日', '一', '二', '三', '四', '五', '六'];

  // ==================== Date & Formatting Helpers ====================
  function toLocalDateStr(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseLocalDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function shiftDateStr(dateStr, deltaDays) {
    const dt = parseLocalDate(dateStr);
    dt.setDate(dt.getDate() + deltaDays);
    return toLocalDateStr(dt);
  }

  function shiftMonthStr(dateStr, deltaMonths) {
    const dt = parseLocalDate(dateStr);
    const targetMonth = dt.getMonth() + deltaMonths;
    const result = new Date(dt.getFullYear(), targetMonth, 1);
    return toLocalDateStr(result);
  }

  function formatDisplayDate(dateStr) {
    return dateStr.replace(/-/g, '.');
  }

  function getWeekdayLabel(dateStr) {
    return WEEKDAYS[parseLocalDate(dateStr).getDay()];
  }

  function formatDuration(minutes) {
    const total = Math.max(0, Math.round(minutes));
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }

  function formatClock(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function formatHHMM(date) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  function addMinutesToHHMM(hhmm, minutes) {
    const [h, m] = (hhmm || '09:00').split(':').map(Number);
    const total = (h * 60 + m + minutes) % 1440;
    const endH = Math.floor(total / 60);
    const endM = total % 60;
    return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
  }

  function getMondayOfWeek(dateStr) {
    const dt = parseLocalDate(dateStr);
    const day = dt.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
    const diff = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + diff);
    return dt;
  }

  function getISOWeekNumber(date) {
    const tmp = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    tmp.setDate(tmp.getDate() + 4 - (tmp.getDay() || 7));
    const yearStart = new Date(tmp.getFullYear(), 0, 1);
    return {
      year: tmp.getFullYear(),
      week: Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7)
    };
  }

  function countWords(text) {
    return (text || '').replace(/\s+/g, '').length;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  // ==================== Storage & Seed Data ====================
  const state = {
    activeTab: 'focus',
    selectedDate: toLocalDateStr(new Date()),
    focusMode: 'timer', // 'timer' | 'manual'
    editingFocusId: null,
    editingJournalId: null,
    selectedMood: 'calm',
    timerSelectedTag: '学习',
    manualSelectedTag: '工作',
    summaryPeriod: 'daily', // 'daily' | 'weekly' | 'monthly'
    summaryRefDate: toLocalDateStr(new Date()),
    summaryFocusView: 'chrono', // 'chrono' | 'grouped'
    tagTargetContext: 'timer',
    theme: 'light',
    sessions: [],
    journals: [],
    tags: [...DEFAULT_TAGS],
    timer: {
      kind: 'countdown', // 'countdown' | 'stopwatch'
      targetMinutes: 25,
      status: 'idle', // 'idle' | 'running' | 'paused'
      startTimestamp: null,
      accumulatedMs: 0,
      sessionStartTime: null,
      intervalId: null
    }
  };

  function loadStorage() {
    try {
      const settings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
      if (settings.theme === 'dark' || settings.theme === 'light') {
        state.theme = settings.theme;
      }
      const savedTags = JSON.parse(localStorage.getItem(STORAGE_KEYS.TAGS) || 'null');
      if (Array.isArray(savedTags) && savedTags.length > 0) {
        state.tags = savedTags;
      }

      const seeded = localStorage.getItem(STORAGE_KEYS.SEEDED);
      const rawSessions = localStorage.getItem(STORAGE_KEYS.FOCUS);
      const rawJournals = localStorage.getItem(STORAGE_KEYS.JOURNALS);

      if (!seeded && !rawSessions && !rawJournals) {
        seedDemoData();
      } else {
        state.sessions = JSON.parse(rawSessions || '[]');
        state.journals = JSON.parse(rawJournals || '[]');
      }
    } catch (e) {
      state.sessions = [];
      state.journals = [];
    }
  }

  function saveSessions() {
    localStorage.setItem(STORAGE_KEYS.FOCUS, JSON.stringify(state.sessions));
  }

  function saveJournals() {
    localStorage.setItem(STORAGE_KEYS.JOURNALS, JSON.stringify(state.journals));
  }

  function saveTags() {
    localStorage.setItem(STORAGE_KEYS.TAGS, JSON.stringify(state.tags));
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify({ theme: state.theme }));
  }

  function seedDemoData() {
    const today = toLocalDateStr(new Date());
    const dMinus1 = shiftDateStr(today, -1);
    const dMinus2 = shiftDateStr(today, -2);
    const dMinus3 = shiftDateStr(today, -3);
    const dMinus5 = shiftDateStr(today, -5);
    const dMinus8 = shiftDateStr(today, -8);
    const dMinus12 = shiftDateStr(today, -12);

    state.sessions = [
      { id: uid(), date: today, startTime: '09:15', duration: 45, title: '阅读《设计心理学》第3章', tag: '阅读', note: '整理了心智模型笔记' },
      { id: uid(), date: today, startTime: '14:00', duration: 60, title: '整理周报与工作任务清单', tag: '工作', note: '' },
      { id: uid(), date: dMinus1, startTime: '10:00', duration: 50, title: '英语词汇与听力练习', tag: '学习', note: 'Unit 7 复习' },
      { id: uid(), date: dMinus1, startTime: '20:30', duration: 35, title: '核心训练与拉伸', tag: '运动', note: '' },
      { id: uid(), date: dMinus2, startTime: '09:30', duration: 90, title: '原型界面草图与排版优化', tag: '工作', note: '确定极简黑白规范' },
      { id: uid(), date: dMinus2, startTime: '21:00', duration: 40, title: '撰写月度复盘提纲', tag: '写作', note: '' },
      { id: uid(), date: dMinus3, startTime: '15:00', duration: 45, title: '数据结构与算法练习', tag: '学习', note: '完成 3 道二叉树题目' },
      { id: uid(), date: dMinus5, startTime: '08:30', duration: 30, title: '晨间慢跑 5km', tag: '运动', note: '' },
      { id: uid(), date: dMinus5, startTime: '19:30', duration: 60, title: '阅读《极简主义》', tag: '阅读', note: '' },
      { id: uid(), date: dMinus8, startTime: '10:15', duration: 75, title: '梳理季度项目架构文档', tag: '工作', note: '' },
      { id: uid(), date: dMinus12, startTime: '16:00', duration: 50, title: '日语语法梳理', tag: '学习', note: '' }
    ];

    state.journals = [
      {
        id: uid(),
        date: today,
        time: '15:30',
        mood: 'focused',
        title: '保持简单与克制',
        content: '今天尝试减少信息干扰，专注完成了读书和任务整理。黑白极简的记录方式让人把注意力真正放回到“做了什么”本身，而不是追求花哨的功能。'
      },
      {
        id: uid(),
        date: dMinus1,
        time: '22:10',
        mood: 'calm',
        title: '规律的夜晚',
        content: '晚上运动完洗了个热水澡，睡前复习了一小时英语。状态平稳，明天继续按计划推进。'
      },
      {
        id: uid(),
        date: dMinus2,
        time: '22:00',
        mood: 'thinking',
        title: '关于少即是多',
        content: '把手头的待办清单删掉了一半不重要的事项，只保留最核心的三件事，效率反而提升了很多。'
      },
      {
        id: uid(),
        date: dMinus5,
        time: '21:15',
        mood: 'sunny',
        title: '久违的晨跑',
        content: '早晨空气很清冽，跑完 5 公里整个人都清醒了，晚上顺利读完了半本书。'
      },
      {
        id: uid(),
        date: dMinus8,
        time: '20:40',
        mood: 'cloudy',
        title: '项目复盘记录',
        content: '文档终于收敛完成，接下来一周可以把重点放在落地执行和细节打磨上。'
      }
    ];

    localStorage.setItem(STORAGE_KEYS.SEEDED, '1');
    saveSessions();
    saveJournals();
  }

  // ==================== Theme & Toast ====================
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const glyph = document.getElementById('theme-glyph');
    if (glyph) glyph.textContent = state.theme === 'dark' ? '○' : '●';
    if (window.MonoAndroidBridge && window.MonoAndroidBridge.setThemeMode) {
      window.MonoAndroidBridge.setThemeMode(state.theme);
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 2400);
  }

  function updateStatusBarClock() {
    const el = document.getElementById('statusbar-time');
    if (el) el.textContent = formatHHMM(new Date());
  }

  // ==================== Navigation & Date Sync ====================
  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.remove('active'));
    document.getElementById(`view-${tab}`).classList.add('active');
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    const mainEl = document.getElementById('app-main');
    if (mainEl) mainEl.scrollTop = 0;
    if (tab === 'summary') {
      renderSummary();
    } else if (tab === 'focus') {
      renderFocusView();
    } else if (tab === 'journal') {
      renderJournalView();
    }
  }

  function setSelectedDate(dateStr) {
    state.selectedDate = dateStr;
    renderDateBars();
    if (state.activeTab === 'focus') renderFocusDayList();
    if (state.activeTab === 'journal') renderJournalDayList();
  }

  function renderDateBars() {
    const formatted = formatDisplayDate(state.selectedDate);
    const weekday = getWeekdayLabel(state.selectedDate);
    document.getElementById('focus-date-text').textContent = formatted;
    document.getElementById('focus-weekday-text').textContent = weekday;
    document.getElementById('focus-date-picker').value = state.selectedDate;

    document.getElementById('journal-date-text').textContent = formatted;
    document.getElementById('journal-weekday-text').textContent = weekday;
    document.getElementById('journal-date-picker').value = state.selectedDate;
  }

  // ==================== Tags & Moods Rendering ====================
  function renderTagSelectors() {
    const renderInto = (containerId, selectedTag, onSelect) => {
      const container = document.getElementById(containerId);
      container.innerHTML = state.tags
        .map((tag) => {
          const active = tag === selectedTag ? 'active' : '';
          return `<button type="button" class="tag-pill ${active}" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`;
        })
        .join('');
      container.querySelectorAll('.tag-pill').forEach((btn) => {
        btn.addEventListener('click', () => onSelect(btn.dataset.tag));
      });
    };

    renderInto('timer-tag-list', state.timerSelectedTag, (tag) => {
      state.timerSelectedTag = tag;
      renderTagSelectors();
    });

    renderInto('manual-tag-list', state.manualSelectedTag, (tag) => {
      state.manualSelectedTag = tag;
      renderTagSelectors();
    });
  }

  function renderMoodSelector() {
    const container = document.getElementById('journal-mood-list');
    container.innerHTML = MOODS.map((m) => {
      const active = m.id === state.selectedMood ? 'active' : '';
      return `<button type="button" class="mood-pill ${active}" data-mood="${m.id}">${m.label}</button>`;
    }).join('');
    container.querySelectorAll('.mood-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedMood = btn.dataset.mood;
        renderMoodSelector();
      });
    });
  }

  // ==================== Focus Timer Engine (Delta Timestamp) ====================
  function getCurrentElapsedMs() {
    const t = state.timer;
    if (t.status === 'running' && t.startTimestamp !== null) {
      return t.accumulatedMs + (Date.now() - t.startTimestamp);
    }
    return t.accumulatedMs;
  }

  function renderTimerUI() {
    const t = state.timer;
    const elapsedMs = getCurrentElapsedMs();
    const targetMs = t.targetMinutes * 60 * 1000;

    const displayEl = document.getElementById('timer-display');
    const progressEl = document.getElementById('timer-progress-fill');
    const statusBadge = document.getElementById('timer-status-label');

    if (t.kind === 'countdown') {
      const remainingMs = Math.max(0, targetMs - elapsedMs);
      displayEl.textContent = formatClock(Math.ceil(remainingMs / 1000));
      const pct = targetMs > 0 ? Math.min(100, (elapsedMs / targetMs) * 100) : 0;
      progressEl.style.width = `${pct.toFixed(1)}%`;
    } else {
      displayEl.textContent = formatClock(Math.floor(elapsedMs / 1000));
      const cyclePct = ((elapsedMs / 1000) % 60) / 60 * 100;
      progressEl.style.width = t.status === 'idle' ? '0%' : `${cyclePct.toFixed(1)}%`;
    }

    statusBadge.textContent =
      t.status === 'running' ? 'RUNNING' : t.status === 'paused' ? 'PAUSED' : 'READY';

    const btnStart = document.getElementById('btn-timer-start');
    const btnPause = document.getElementById('btn-timer-pause');
    const btnFinish = document.getElementById('btn-timer-finish');

    if (t.status === 'idle') {
      btnStart.classList.remove('hidden');
      btnStart.textContent = '开始专注';
      btnPause.classList.add('hidden');
      btnFinish.classList.add('hidden');
    } else if (t.status === 'running') {
      btnStart.classList.add('hidden');
      btnPause.classList.remove('hidden');
      btnPause.textContent = '暂停';
      btnFinish.classList.remove('hidden');
    } else {
      btnStart.classList.remove('hidden');
      btnStart.textContent = '继续';
      btnPause.classList.add('hidden');
      btnFinish.classList.remove('hidden');
    }
  }

  function tickTimer() {
    const t = state.timer;
    if (t.status !== 'running') return;
    const elapsedMs = getCurrentElapsedMs();
    if (t.kind === 'countdown' && elapsedMs >= t.targetMinutes * 60 * 1000) {
      completeTimerSession(true);
      return;
    }
    renderTimerUI();
  }

  function startTimer() {
    const t = state.timer;
    if (t.status === 'running') return;
    if (t.status === 'idle') {
      t.sessionStartTime = formatHHMM(new Date());
      t.accumulatedMs = 0;
    }
    t.startTimestamp = Date.now();
    t.status = 'running';
    clearInterval(t.intervalId);
    t.intervalId = setInterval(tickTimer, 200);
    renderTimerUI();
  }

  function pauseTimer() {
    const t = state.timer;
    if (t.status !== 'running') return;
    t.accumulatedMs += Date.now() - t.startTimestamp;
    t.startTimestamp = null;
    t.status = 'paused';
    clearInterval(t.intervalId);
    renderTimerUI();
  }

  function resetTimer() {
    const t = state.timer;
    clearInterval(t.intervalId);
    t.intervalId = null;
    t.status = 'idle';
    t.startTimestamp = null;
    t.accumulatedMs = 0;
    t.sessionStartTime = null;
    renderTimerUI();
  }

  function completeTimerSession(autoCompleted) {
    const t = state.timer;
    const elapsedMs = getCurrentElapsedMs();
    clearInterval(t.intervalId);
    t.intervalId = null;

    let minutes = autoCompleted
      ? t.targetMinutes
      : Math.round(elapsedMs / 60000);

    if (!autoCompleted && elapsedMs < 30000) {
      if (!confirm('当前专注不足 1 分钟，是否按 1 分钟记录？')) {
        t.status = 'paused';
        t.accumulatedMs = elapsedMs;
        t.startTimestamp = null;
        renderTimerUI();
        return;
      }
      minutes = 1;
    } else {
      minutes = Math.max(1, minutes);
    }

    const titleInput = document.getElementById('timer-task-input');
    const title = titleInput.value.trim() || `${state.timerSelectedTag}专注`;
    const recordDate = toLocalDateStr(new Date());

    state.sessions.push({
      id: uid(),
      date: recordDate,
      startTime: t.sessionStartTime || formatHHMM(new Date()),
      duration: minutes,
      title,
      tag: state.timerSelectedTag,
      note: ''
    });
    saveSessions();

    titleInput.value = '';
    resetTimer();
    if (state.selectedDate !== recordDate) {
      setSelectedDate(recordDate);
    } else {
      renderFocusDayList();
    }
    showToast(autoCompleted ? `倒计时结束，已记录 ${minutes} 分钟` : `已记录专注 ${minutes} 分钟`);
  }

  // ==================== Focus View & Manual Entry ====================
  function renderFocusView() {
    renderDateBars();
    renderTagSelectors();
    renderTimerUI();
    renderFocusDayList();
  }

  function renderFocusDayList() {
    const listEl = document.getElementById('focus-day-list');
    const metaEl = document.getElementById('focus-day-summary-meta');
    const daySessions = state.sessions
      .filter((s) => s.date === state.selectedDate)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const totalMin = daySessions.reduce((acc, s) => acc + s.duration, 0);
    metaEl.textContent = `${formatDuration(totalMin)} · ${daySessions.length}次`;

    if (daySessions.length === 0) {
      listEl.innerHTML = '<div class="empty-box">当天暂无专注记录 · 开始计时或手动补录一笔</div>';
      return;
    }

    listEl.innerHTML = daySessions
      .map((s) => {
        const endTime = addMinutesToHHMM(s.startTime, s.duration);
        const noteHtml = s.note ? `<div class="log-note">${escapeHtml(s.note)}</div>` : '';
        return `
          <div class="log-item">
            <div class="log-item-main">
              <div class="log-item-top">
                <span class="log-time mono-num">${escapeHtml(s.startTime)} - ${endTime}</span>
                <span class="log-tag">#${escapeHtml(s.tag)}</span>
              </div>
              <div class="log-title">${escapeHtml(s.title)}</div>
              ${noteHtml}
            </div>
            <div class="log-item-right">
              <span class="log-duration mono-num">${formatDuration(s.duration)}</span>
              <div class="item-actions">
                <button type="button" class="mini-btn" data-edit-focus="${s.id}">编辑</button>
                <button type="button" class="mini-btn" data-del-focus="${s.id}">删除</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-edit-focus]').forEach((btn) => {
      btn.addEventListener('click', () => startEditFocus(btn.dataset.editFocus));
    });
    listEl.querySelectorAll('[data-del-focus]').forEach((btn) => {
      btn.addEventListener('click', () => deleteFocus(btn.dataset.delFocus));
    });
  }

  function switchFocusMode(mode) {
    state.focusMode = mode;
    document.querySelectorAll('[data-focus-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.focusMode === mode);
    });
    document.getElementById('focus-panel-timer').classList.toggle('hidden', mode !== 'timer');
    document.getElementById('focus-panel-manual').classList.toggle('hidden', mode !== 'manual');
  }

  function startEditFocus(id) {
    const item = state.sessions.find((s) => s.id === id);
    if (!item) return;
    state.editingFocusId = id;
    switchFocusMode('manual');
    document.getElementById('manual-form-title').textContent = '编辑专注记录';
    document.getElementById('btn-manual-cancel-edit').classList.remove('hidden');
    document.getElementById('manual-task-input').value = item.title;
    document.getElementById('manual-start-time').value = item.startTime;
    document.getElementById('manual-duration').value = item.duration;
    document.getElementById('manual-note-input').value = item.note || '';
    if (!state.tags.includes(item.tag)) {
      state.tags.push(item.tag);
      saveTags();
    }
    state.manualSelectedTag = item.tag;
    renderTagSelectors();
    document.getElementById('btn-manual-save').textContent = '更新专注记录';
  }

  function cancelEditFocus() {
    state.editingFocusId = null;
    document.getElementById('manual-form-title').textContent = '手动补录专注';
    document.getElementById('btn-manual-cancel-edit').classList.add('hidden');
    document.getElementById('manual-task-input').value = '';
    document.getElementById('manual-note-input').value = '';
    document.getElementById('manual-duration').value = '45';
    document.getElementById('btn-manual-save').textContent = '保存专注记录';
  }

  function saveManualFocus() {
    const title = document.getElementById('manual-task-input').value.trim();
    const startTime = document.getElementById('manual-start-time').value || '09:00';
    const duration = parseInt(document.getElementById('manual-duration').value, 10);
    const note = document.getElementById('manual-note-input').value.trim();

    if (!title) {
      showToast('请输入专注事项名称');
      return;
    }
    if (!duration || duration < 1 || duration > 1440) {
      showToast('请输入 1 - 1440 之间的有效分钟数');
      return;
    }

    if (state.editingFocusId) {
      const idx = state.sessions.findIndex((s) => s.id === state.editingFocusId);
      if (idx !== -1) {
        state.sessions[idx] = {
          ...state.sessions[idx],
          title,
          tag: state.manualSelectedTag,
          startTime,
          duration,
          note
        };
      }
      cancelEditFocus();
      showToast('专注记录已更新');
    } else {
      state.sessions.push({
        id: uid(),
        date: state.selectedDate,
        startTime,
        duration,
        title,
        tag: state.manualSelectedTag,
        note
      });
      document.getElementById('manual-task-input').value = '';
      document.getElementById('manual-note-input').value = '';
      showToast(`已补录 ${formatDuration(duration)} 专注`);
    }
    saveSessions();
    renderFocusDayList();
  }

  function deleteFocus(id) {
    if (!confirm('确认删除这条专注记录？')) return;
    state.sessions = state.sessions.filter((s) => s.id !== id);
    if (state.editingFocusId === id) cancelEditFocus();
    saveSessions();
    renderFocusDayList();
    showToast('已删除');
  }

  // ==================== Journal View & CRUD ====================
  function renderJournalView() {
    renderDateBars();
    renderMoodSelector();
    renderJournalDayList();
  }

  function renderJournalDayList() {
    const listEl = document.getElementById('journal-day-list');
    const metaEl = document.getElementById('journal-day-meta');
    const entries = state.journals
      .filter((j) => j.date === state.selectedDate)
      .sort((a, b) => b.time.localeCompare(a.time));

    metaEl.textContent = `${entries.length} 篇`;

    if (entries.length === 0) {
      listEl.innerHTML = '<div class="empty-box">当天暂无日记 · 写下今天的记录吧</div>';
      return;
    }

    listEl.innerHTML = entries
      .map((j) => {
        const moodObj = MOODS.find((m) => m.id === j.mood) || MOODS[3];
        const titleHtml = j.title ? `<div class="journal-title">${escapeHtml(j.title)}</div>` : '';
        return `
          <article class="journal-card">
            <div class="journal-card-head">
              <div class="journal-meta-left">
                <span class="mono-num">${escapeHtml(j.time)}</span>
                <span>${moodObj.label}</span>
              </div>
              <div class="item-actions">
                <button type="button" class="mini-btn" data-edit-journal="${j.id}">编辑</button>
                <button type="button" class="mini-btn" data-del-journal="${j.id}">删除</button>
              </div>
            </div>
            ${titleHtml}
            <div class="journal-body">${escapeHtml(j.content)}</div>
            <div class="journal-foot mono-num">
              <span>${formatDisplayDate(j.date)}</span>
              <span>${countWords(j.content)} 字</span>
            </div>
          </article>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-edit-journal]').forEach((btn) => {
      btn.addEventListener('click', () => startEditJournal(btn.dataset.editJournal));
    });
    listEl.querySelectorAll('[data-del-journal]').forEach((btn) => {
      btn.addEventListener('click', () => deleteJournal(btn.dataset.delJournal));
    });
  }

  function saveJournalEntry() {
    const title = document.getElementById('journal-title-input').value.trim();
    const content = document.getElementById('journal-content-input').value.trim();

    if (!content) {
      showToast('日记正文不能为空');
      return;
    }

    if (state.editingJournalId) {
      const idx = state.journals.findIndex((j) => j.id === state.editingJournalId);
      if (idx !== -1) {
        state.journals[idx] = {
          ...state.journals[idx],
          mood: state.selectedMood,
          title,
          content
        };
      }
      cancelEditJournal();
      showToast('日记已更新');
    } else {
      state.journals.push({
        id: uid(),
        date: state.selectedDate,
        time: formatHHMM(new Date()),
        mood: state.selectedMood,
        title,
        content
      });
      document.getElementById('journal-title-input').value = '';
      document.getElementById('journal-content-input').value = '';
      document.getElementById('journal-word-count').textContent = '0 字';
      showToast('日记已保存');
    }

    saveJournals();
    renderJournalDayList();
  }

  function startEditJournal(id) {
    const entry = state.journals.find((j) => j.id === id);
    if (!entry) return;
    state.editingJournalId = id;
    state.selectedMood = entry.mood || 'calm';
    renderMoodSelector();
    document.getElementById('journal-editor-title').textContent = '编辑日记';
    document.getElementById('btn-journal-cancel-edit').classList.remove('hidden');
    document.getElementById('journal-title-input').value = entry.title || '';
    document.getElementById('journal-content-input').value = entry.content;
    document.getElementById('journal-word-count').textContent = `${countWords(entry.content)} 字`;
    document.getElementById('btn-journal-save').textContent = '更新日记';
    document.getElementById('app-main').scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEditJournal() {
    state.editingJournalId = null;
    document.getElementById('journal-editor-title').textContent = '记录今日';
    document.getElementById('btn-journal-cancel-edit').classList.add('hidden');
    document.getElementById('journal-title-input').value = '';
    document.getElementById('journal-content-input').value = '';
    document.getElementById('journal-word-count').textContent = '0 字';
    document.getElementById('btn-journal-save').textContent = '保存日记';
  }

  function deleteJournal(id) {
    if (!confirm('确认删除这篇日记？')) return;
    state.journals = state.journals.filter((j) => j.id !== id);
    if (state.editingJournalId === id) cancelEditJournal();
    saveJournals();
    renderJournalDayList();
    showToast('日记已删除');
  }

  // ==================== Summary Engine (Daily / Weekly / Monthly) ====================
  function getPeriodRange(period, refDateStr) {
    const ref = parseLocalDate(refDateStr);
    if (period === 'daily') {
      return {
        startStr: refDateStr,
        endStr: refDateStr,
        daysCount: 1,
        title: `${formatDisplayDate(refDateStr)} ${getWeekdayLabel(refDateStr)}`,
        sub: refDateStr
      };
    }

    if (period === 'weekly') {
      const monday = getMondayOfWeek(refDateStr);
      const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
      const startStr = toLocalDateStr(monday);
      const endStr = toLocalDateStr(sunday);
      const iso = getISOWeekNumber(monday);
      const fmtShort = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
      return {
        startStr,
        endStr,
        daysCount: 7,
        monday,
        title: `${iso.year}年第${iso.week}周`,
        sub: `${fmtShort(monday)} - ${fmtShort(sunday)}`
      };
    }

    // monthly
    const year = ref.getFullYear();
    const month = ref.getMonth();
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    return {
      startStr: toLocalDateStr(first),
      endStr: toLocalDateStr(last),
      daysCount: last.getDate(),
      year,
      month,
      title: `${year}年${month + 1}月`,
      sub: `${toLocalDateStr(first)} ~ ${toLocalDateStr(last)}`
    };
  }

  function collectPeriodData() {
    const range = getPeriodRange(state.summaryPeriod, state.summaryRefDate);
    const sessions = state.sessions
      .filter((s) => s.date >= range.startStr && s.date <= range.endStr)
      .sort((a, b) => (a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)));

    const journals = state.journals
      .filter((j) => j.date >= range.startStr && j.date <= range.endStr)
      .sort((a, b) => (a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date)));

    return { range, sessions, journals };
  }

  function renderSummary() {
    const { range, sessions, journals } = collectPeriodData();

    document.getElementById('summary-period-title').textContent = range.title;
    document.getElementById('summary-period-sub').textContent = range.sub;

    // 1. Stats Cards
    const totalMinutes = sessions.reduce((sum, s) => sum + s.duration, 0);
    const sessionCount = sessions.length;
    const avgSession = sessionCount > 0 ? Math.round(totalMinutes / sessionCount) : 0;
    const activeFocusDays = new Set(sessions.map((s) => s.date)).size;
    const totalJournalWords = journals.reduce((sum, j) => sum + countWords(j.content), 0);

    document.getElementById('stat-total-time').textContent = formatDuration(totalMinutes);
    document.getElementById('stat-total-minutes').textContent = `共 ${totalMinutes} 分钟`;
    document.getElementById('stat-session-count').textContent = String(sessionCount);
    document.getElementById('stat-avg-session').textContent = `单次均 ${formatDuration(avgSession)}`;

    const thirdLabel = document.getElementById('stat-third-label');
    const thirdValue = document.getElementById('stat-third-value');
    const thirdSub = document.getElementById('stat-third-sub');

    if (state.summaryPeriod === 'daily') {
      const longest = sessions.reduce((max, s) => Math.max(max, s.duration), 0);
      const uniqueTags = new Set(sessions.map((s) => s.tag)).size;
      thirdLabel.textContent = '最长单次';
      thirdValue.textContent = formatDuration(longest);
      thirdSub.textContent = `涉及 ${uniqueTags} 个标签`;
    } else {
      const dailyAvg = Math.round(totalMinutes / range.daysCount);
      thirdLabel.textContent = '专注天数';
      thirdValue.textContent = `${activeFocusDays}/${range.daysCount}`;
      thirdSub.textContent = `日均 ${formatDuration(dailyAvg)}`;
    }

    document.getElementById('stat-journal-count').textContent = `${journals.length} 篇`;
    document.getElementById('stat-journal-words').textContent = `共 ${totalJournalWords} 字`;

    // 2. Category Breakdown
    renderCategoryBars(sessions, totalMinutes);

    // 3. Time Trend Chart
    renderTrendChart(range, sessions, journals);

    // 4. Focus Matters List
    renderSummaryFocusList(sessions);

    // 5. Journal Compilation List
    renderSummaryJournalList(journals);
  }

  function renderCategoryBars(sessions, totalMinutes) {
    const container = document.getElementById('summary-category-bars');
    if (sessions.length === 0) {
      container.innerHTML = '<div class="empty-box">本周期暂无专注数据</div>';
      return;
    }

    const map = {};
    sessions.forEach((s) => {
      map[s.tag] = (map[s.tag] || 0) + s.duration;
    });

    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
    container.innerHTML = sorted
      .map(([tag, mins]) => {
        const pct = totalMinutes > 0 ? Math.round((mins / totalMinutes) * 100) : 0;
        return `
          <div class="cat-bar-item">
            <div class="cat-bar-head">
              <span>#${escapeHtml(tag)}</span>
              <span class="mono-num">${formatDuration(mins)} (${pct}%)</span>
            </div>
            <div class="cat-bar-track">
              <div class="cat-bar-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderTrendChart(range, sessions, journals) {
    const titleEl = document.getElementById('summary-chart-title');
    const legendEl = document.getElementById('summary-chart-legend');
    const bodyEl = document.getElementById('summary-chart-body');

    if (state.summaryPeriod === 'daily') {
      titleEl.textContent = '24小时专注分布';
      legendEl.textContent = '■ 有专注';
      const hourMinutes = new Array(24).fill(0);
      sessions.forEach((s) => {
        const [h, m] = s.startTime.split(':').map(Number);
        let rem = s.duration;
        let curHour = h;
        let firstHourAvail = 60 - m;
        while (rem > 0 && curHour < 24) {
          const take = Math.min(rem, curHour === h ? firstHourAvail : 60);
          hourMinutes[curHour] += take;
          rem -= take;
          curHour++;
        }
      });

      bodyEl.innerHTML = `
        <div class="day-hours-grid">
          ${hourMinutes
            .map((mins, h) => {
              const cls = mins >= 30 ? 'active' : mins > 0 ? 'partial' : '';
              return `<div class="hour-cell ${cls}" title="${String(h).padStart(2, '0')}:00 · ${mins}m">
                <span class="mono-num">${String(h).padStart(2, '0')}</span>
                <span class="mono-num">${mins > 0 ? mins + 'm' : '-'}</span>
              </div>`;
            })
            .join('')}
        </div>
      `;
      return;
    }

    if (state.summaryPeriod === 'weekly') {
      titleEl.textContent = '本周每日专注柱状图';
      legendEl.textContent = '● 当日有日记';
      const days = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(range.monday.getFullYear(), range.monday.getMonth(), range.monday.getDate() + i);
        const dStr = toLocalDateStr(d);
        const mins = sessions.filter((s) => s.date === dStr).reduce((a, s) => a + s.duration, 0);
        const hasJournal = journals.some((j) => j.date === dStr);
        days.push({
          dStr,
          label: WEEKDAYS_SHORT[d.getDay()],
          mins,
          hasJournal
        });
      }
      const maxMin = Math.max(60, ...days.map((d) => d.mins));

      bodyEl.innerHTML = `
        <div class="week-chart">
          ${days
            .map((d) => {
              const pct = Math.round((d.mins / maxMin) * 100);
              const zeroCls = d.mins === 0 ? 'zero' : '';
              return `
                <div class="week-bar-col" data-jump-day="${d.dStr}" title="点击查看 ${d.dStr} 每日总结">
                  <span class="week-bar-val mono-num">${d.mins > 0 ? d.mins : ''}</span>
                  <div class="week-bar-track">
                    <div class="week-bar-fill ${zeroCls}" style="height: ${Math.max(2, pct)}%"></div>
                  </div>
                  <span class="week-bar-day">${d.label}</span>
                  <span class="week-bar-dot">${d.hasJournal ? '●' : ''}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      `;

      bodyEl.querySelectorAll('[data-jump-day]').forEach((el) => {
        el.addEventListener('click', () => {
          state.summaryPeriod = 'daily';
          state.summaryRefDate = el.dataset.jumpDay;
          syncPeriodButtons();
          renderSummary();
        });
      });
      return;
    }

    // Monthly calendar heatmap
    titleEl.textContent = '本月专注与日记热力日历';
    legendEl.textContent = '点击日期查看当天';
    const firstDay = new Date(range.year, range.month, 1);
    const startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1; // Mon = 0 .. Sun = 6
    const todayStr = toLocalDateStr(new Date());

    const dayMinutesMap = {};
    sessions.forEach((s) => {
      dayMinutesMap[s.date] = (dayMinutesMap[s.date] || 0) + s.duration;
    });
    const journalDaySet = new Set(journals.map((j) => j.date));

    let cellsHtml = '';
    for (let i = 0; i < startOffset; i++) {
      cellsHtml += '<div class="cal-day-cell empty"></div>';
    }
    for (let dayNum = 1; dayNum <= range.daysCount; dayNum++) {
      const dStr = toLocalDateStr(new Date(range.year, range.month, dayNum));
      const mins = dayMinutesMap[dStr] || 0;
      const hasJ = journalDaySet.has(dStr);
      let heatCls = '';
      if (mins >= 120) heatCls = 'heat-4';
      else if (mins >= 60) heatCls = 'heat-3';
      else if (mins >= 30) heatCls = 'heat-2';
      else if (mins > 0) heatCls = 'heat-1';

      const todayCls = dStr === todayStr ? 'today-ring' : '';
      cellsHtml += `
        <div class="cal-day-cell ${heatCls} ${todayCls}" data-jump-day="${dStr}" title="${dStr}: 专注 ${mins}m${hasJ ? ' · 有日记' : ''}">
          <span class="mono-num">${dayNum}</span>
          <span class="cal-journal-dot">${hasJ ? '•' : '&nbsp;'}</span>
        </div>
      `;
    }

    bodyEl.innerHTML = `
      <div class="month-cal-header">
        <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
      </div>
      <div class="month-cal-grid">${cellsHtml}</div>
      <div class="heatmap-legend">
        <span>• 代表当日写了日记</span>
        <span class="legend-swatches">
          少
          <span class="swatch" style="background: var(--bg)"></span>
          <span class="swatch" style="background: var(--heat-1)"></span>
          <span class="swatch" style="background: var(--heat-2)"></span>
          <span class="swatch" style="background: var(--heat-3)"></span>
          <span class="swatch" style="background: var(--heat-4)"></span>
          多
        </span>
      </div>
    `;

    bodyEl.querySelectorAll('[data-jump-day]').forEach((el) => {
      el.addEventListener('click', () => {
        state.summaryPeriod = 'daily';
        state.summaryRefDate = el.dataset.jumpDay;
        syncPeriodButtons();
        renderSummary();
      });
    });
  }

  function renderSummaryFocusList(sessions) {
    const container = document.getElementById('summary-focus-list');
    if (sessions.length === 0) {
      container.innerHTML = '<div class="empty-box">本周期暂无专注事项记录</div>';
      return;
    }

    if (state.summaryFocusView === 'grouped') {
      const grouped = {};
      sessions.forEach((s) => {
        const key = `${s.title}|||${s.tag}`;
        if (!grouped[key]) {
          grouped[key] = { title: s.title, tag: s.tag, count: 0, total: 0 };
        }
        grouped[key].count += 1;
        grouped[key].total += s.duration;
      });
      const rows = Object.values(grouped).sort((a, b) => b.total - a.total);
      container.innerHTML = rows
        .map((r) => `
          <div class="summary-row">
            <div class="summary-row-left">
              <div class="summary-row-title">${escapeHtml(r.title)}</div>
              <div class="summary-row-sub">#${escapeHtml(r.tag)} · 完成 ${r.count} 次</div>
            </div>
            <div class="summary-row-val mono-num">${formatDuration(r.total)}</div>
          </div>
        `)
        .join('');
      return;
    }

    // Chronological
    container.innerHTML = sessions
      .map((s) => {
        const end = addMinutesToHHMM(s.startTime, s.duration);
        const datePrefix = state.summaryPeriod === 'daily' ? '' : `${formatDisplayDate(s.date)} · `;
        const noteStr = s.note ? ` · ${escapeHtml(s.note)}` : '';
        return `
          <div class="summary-row">
            <div class="summary-row-left">
              <div class="summary-row-title">${escapeHtml(s.title)}</div>
              <div class="summary-row-sub mono-num">${datePrefix}${escapeHtml(s.startTime)}-${end} · #${escapeHtml(s.tag)}${noteStr}</div>
            </div>
            <div class="summary-row-val mono-num">${formatDuration(s.duration)}</div>
          </div>
        `;
      })
      .join('');
  }

  function renderSummaryJournalList(journals) {
    const container = document.getElementById('summary-journal-list');
    document.getElementById('summary-journal-meta').textContent = `${journals.length} 篇`;

    if (journals.length === 0) {
      container.innerHTML = '<div class="empty-box">本周期暂无日记</div>';
      return;
    }

    container.innerHTML = journals
      .map((j) => {
        const moodObj = MOODS.find((m) => m.id === j.mood) || MOODS[3];
        const titleHtml = j.title ? `<div class="journal-title">${escapeHtml(j.title)}</div>` : '';
        return `
          <div class="journal-card">
            <div class="journal-card-head">
              <div class="journal-meta-left mono-num">
                <span>${formatDisplayDate(j.date)} ${getWeekdayLabel(j.date)}</span>
                <span>${escapeHtml(j.time)}</span>
                <span>${moodObj.label}</span>
              </div>
              <span class="mono-num muted-text">${countWords(j.content)} 字</span>
            </div>
            ${titleHtml}
            <div class="journal-body">${escapeHtml(j.content)}</div>
          </div>
        `;
      })
      .join('');
  }

  function syncPeriodButtons() {
    document.querySelectorAll('[data-summary-period]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.summaryPeriod === state.summaryPeriod);
    });
  }

  function buildMarkdownSummary() {
    const { range, sessions, journals } = collectPeriodData();
    const totalMinutes = sessions.reduce((sum, s) => sum + s.duration, 0);
    const totalWords = journals.reduce((sum, j) => sum + countWords(j.content), 0);
    const periodName =
      state.summaryPeriod === 'daily' ? '每日总结' : state.summaryPeriod === 'weekly' ? '每周总结' : '每月总结';

    const lines = [];
    lines.push(`# MONO ${periodName} · ${range.title}`);
    if (range.sub !== range.title) lines.push(`周期：${range.sub}`);
    lines.push('');
    lines.push('## 一、数据统计');
    lines.push(`- 总专注时长：${formatDuration(totalMinutes)}（共 ${totalMinutes} 分钟）`);
    lines.push(`- 专注次数：${sessions.length} 次`);
    if (state.summaryPeriod !== 'daily') {
      const activeDays = new Set(sessions.map((s) => s.date)).size;
      lines.push(`- 专注天数：${activeDays}/${range.daysCount} 天（日均 ${formatDuration(Math.round(totalMinutes / range.daysCount))}）`);
    }
    lines.push(`- 日记篇数：${journals.length} 篇（共 ${totalWords} 字）`);

    const catMap = {};
    sessions.forEach((s) => {
      catMap[s.tag] = (catMap[s.tag] || 0) + s.duration;
    });
    const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    if (catEntries.length > 0) {
      lines.push('');
      lines.push('## 二、分类占比');
      catEntries.forEach(([tag, mins]) => {
        const pct = totalMinutes > 0 ? Math.round((mins / totalMinutes) * 100) : 0;
        lines.push(`- #${tag}：${formatDuration(mins)} (${pct}%)`);
      });
    }

    lines.push('');
    lines.push('## 三、做过的事（专注清单）');
    if (sessions.length === 0) {
      lines.push('（无记录）');
    } else {
      sessions.forEach((s) => {
        const end = addMinutesToHHMM(s.startTime, s.duration);
        const noteStr = s.note ? ` — ${s.note}` : '';
        lines.push(`- [${s.date} ${s.startTime}-${end}] ${s.title} (#${s.tag}) · ${formatDuration(s.duration)}${noteStr}`);
      });
    }

    lines.push('');
    lines.push('## 四、日记汇总');
    if (journals.length === 0) {
      lines.push('（无日记）');
    } else {
      journals.forEach((j) => {
        const moodObj = MOODS.find((m) => m.id === j.mood) || MOODS[3];
        const titleStr = j.title ? `「${j.title}」` : '';
        lines.push(`### ${j.date} ${j.time} ${moodObj.label} ${titleStr}`);
        lines.push(j.content);
        lines.push('');
      });
    }

    return lines.join('\n');
  }

  // ==================== Data Backup Modal ====================
  function openDataModal() {
    const totalFocusMins = state.sessions.reduce((sum, s) => sum + s.duration, 0);
    document.getElementById('modal-db-stats').textContent =
      `当前已保存：${state.sessions.length} 条专注（累计 ${formatDuration(totalFocusMins)}） · ${state.journals.length} 篇日记`;
    document.getElementById('data-modal').classList.remove('hidden');
  }

  function exportJsonBackup() {
    const payload = {
      app: 'MONO Focus & Diary',
      exportedAt: new Date().toISOString(),
      tags: state.tags,
      sessions: state.sessions,
      journals: state.journals
    };
    const jsonString = JSON.stringify(payload, null, 2);
    const filename = `mono-backup-${toLocalDateStr(new Date())}.json`;
    if (window.MonoAndroidBridge && window.MonoAndroidBridge.exportJson) {
      window.MonoAndroidBridge.exportJson(filename, jsonString);
      return;
    }
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON 备份已导出');
  }

  function importJsonBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!Array.isArray(data.sessions) || !Array.isArray(data.journals)) {
          showToast('备份文件格式无效');
          return;
        }
        state.sessions = data.sessions;
        state.journals = data.journals;
        if (Array.isArray(data.tags) && data.tags.length > 0) {
          state.tags = data.tags;
          saveTags();
        }
        saveSessions();
        saveJournals();
        document.getElementById('data-modal').classList.add('hidden');
        switchTab(state.activeTab);
        showToast('备份数据已恢复');
      } catch (e) {
        showToast('解析 JSON 失败');
      }
    };
    reader.readAsText(file);
  }

  // ==================== Event Bindings ====================
  function bindEvents() {
    // Bottom Navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Theme Toggle
    document.getElementById('btn-theme').addEventListener('click', () => {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      saveSettings();
      applyTheme();
    });

    // Date Navigators (Focus & Journal)
    document.querySelectorAll('[data-date-shift]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = parseInt(btn.dataset.dateShift, 10);
        setSelectedDate(shiftDateStr(state.selectedDate, delta));
      });
    });

    const onDatePickerChange = (e) => {
      if (e.target.value) setSelectedDate(e.target.value);
    };
    document.getElementById('focus-date-picker').addEventListener('change', onDatePickerChange);
    document.getElementById('journal-date-picker').addEventListener('change', onDatePickerChange);
    document.getElementById('focus-date-display').addEventListener('click', () => {
      const picker = document.getElementById('focus-date-picker');
      if (picker.showPicker) picker.showPicker();
      else picker.click();
    });
    document.getElementById('journal-date-display').addEventListener('click', () => {
      const picker = document.getElementById('journal-date-picker');
      if (picker.showPicker) picker.showPicker();
      else picker.click();
    });

    document.getElementById('focus-today-btn').addEventListener('click', () => {
      setSelectedDate(toLocalDateStr(new Date()));
    });
    document.getElementById('journal-today-btn').addEventListener('click', () => {
      setSelectedDate(toLocalDateStr(new Date()));
    });

    // Focus Mode Switch
    document.querySelectorAll('[data-focus-mode]').forEach((btn) => {
      btn.addEventListener('click', () => switchFocusMode(btn.dataset.focusMode));
    });

    // Timer Kind Switch
    document.querySelectorAll('[data-timer-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.timer.status !== 'idle') {
          showToast('请先重置当前计时器再切换模式');
          return;
        }
        state.timer.kind = btn.dataset.timerKind;
        document.querySelectorAll('[data-timer-kind]').forEach((b) => {
          b.classList.toggle('active', b.dataset.timerKind === state.timer.kind);
        });
        document.getElementById('countdown-presets').classList.toggle('hidden', state.timer.kind !== 'countdown');
        document.getElementById('custom-minute-box').classList.add('hidden');
        renderTimerUI();
      });
    });

    // Countdown Presets
    document.querySelectorAll('#countdown-presets [data-minutes]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.timer.status !== 'idle') {
          showToast('计时进行中，请先重置');
          return;
        }
        state.timer.targetMinutes = parseInt(btn.dataset.minutes, 10);
        document.querySelectorAll('#countdown-presets .preset-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('custom-minute-box').classList.add('hidden');
        renderTimerUI();
      });
    });

    document.getElementById('btn-custom-minutes').addEventListener('click', () => {
      if (state.timer.status !== 'idle') {
        showToast('计时进行中，请先重置');
        return;
      }
      document.getElementById('custom-minute-box').classList.toggle('hidden');
    });

    document.getElementById('btn-apply-custom-minutes').addEventListener('click', () => {
      const val = parseInt(document.getElementById('custom-minutes-input').value, 10);
      if (!val || val < 1 || val > 600) {
        showToast('请输入 1 - 600 分钟');
        return;
      }
      state.timer.targetMinutes = val;
      document.querySelectorAll('#countdown-presets .preset-btn').forEach((b) => b.classList.remove('active'));
      document.getElementById('btn-custom-minutes').classList.add('active');
      document.getElementById('custom-minute-box').classList.add('hidden');
      renderTimerUI();
    });

    // Timer Controls
    document.getElementById('btn-timer-start').addEventListener('click', startTimer);
    document.getElementById('btn-timer-pause').addEventListener('click', pauseTimer);
    document.getElementById('btn-timer-finish').addEventListener('click', () => completeTimerSession(false));
    document.getElementById('btn-timer-reset').addEventListener('click', () => {
      resetTimer();
      showToast('计时器已重置');
    });

    // Manual Entry Controls
    document.querySelectorAll('.manual-dur-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('manual-duration').value = btn.dataset.dur;
      });
    });
    document.getElementById('btn-manual-save').addEventListener('click', saveManualFocus);
    document.getElementById('btn-manual-cancel-edit').addEventListener('click', cancelEditFocus);

    // Custom Tag Modal
    const openTagModal = (ctx) => {
      state.tagTargetContext = ctx;
      document.getElementById('new-tag-input').value = '';
      document.getElementById('tag-modal').classList.remove('hidden');
      document.getElementById('new-tag-input').focus();
    };
    document.getElementById('btn-add-tag-timer').addEventListener('click', () => openTagModal('timer'));
    document.getElementById('btn-add-tag-manual').addEventListener('click', () => openTagModal('manual'));
    document.getElementById('btn-close-tag-modal').addEventListener('click', () => {
      document.getElementById('tag-modal').classList.add('hidden');
    });
    document.getElementById('btn-confirm-new-tag').addEventListener('click', () => {
      const val = document.getElementById('new-tag-input').value.trim().replace(/^#/, '');
      if (!val) {
        showToast('请输入标签名称');
        return;
      }
      if (!state.tags.includes(val)) {
        state.tags.push(val);
        saveTags();
      }
      if (state.tagTargetContext === 'timer') state.timerSelectedTag = val;
      else state.manualSelectedTag = val;
      renderTagSelectors();
      document.getElementById('tag-modal').classList.add('hidden');
      showToast(`已添加标签 #${val}`);
    });

    // Journal Controls
    document.getElementById('journal-content-input').addEventListener('input', (e) => {
      document.getElementById('journal-word-count').textContent = `${countWords(e.target.value)} 字`;
    });
    document.getElementById('btn-journal-save').addEventListener('click', saveJournalEntry);
    document.getElementById('btn-journal-cancel-edit').addEventListener('click', cancelEditJournal);

    // Summary Period Switcher
    document.querySelectorAll('[data-summary-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.summaryPeriod = btn.dataset.summaryPeriod;
        syncPeriodButtons();
        renderSummary();
      });
    });

    document.getElementById('summary-prev-btn').addEventListener('click', () => {
      if (state.summaryPeriod === 'daily') state.summaryRefDate = shiftDateStr(state.summaryRefDate, -1);
      else if (state.summaryPeriod === 'weekly') state.summaryRefDate = shiftDateStr(state.summaryRefDate, -7);
      else state.summaryRefDate = shiftMonthStr(state.summaryRefDate, -1);
      renderSummary();
    });

    document.getElementById('summary-next-btn').addEventListener('click', () => {
      if (state.summaryPeriod === 'daily') state.summaryRefDate = shiftDateStr(state.summaryRefDate, 1);
      else if (state.summaryPeriod === 'weekly') state.summaryRefDate = shiftDateStr(state.summaryRefDate, 7);
      else state.summaryRefDate = shiftMonthStr(state.summaryRefDate, 1);
      renderSummary();
    });

    document.getElementById('summary-today-btn').addEventListener('click', () => {
      state.summaryRefDate = toLocalDateStr(new Date());
      renderSummary();
    });

    document.querySelectorAll('[data-focus-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.summaryFocusView = btn.dataset.focusView;
        document.querySelectorAll('[data-focus-view]').forEach((b) => {
          b.classList.toggle('active', b.dataset.focusView === state.summaryFocusView);
        });
        renderSummary();
      });
    });

    document.getElementById('btn-copy-summary').addEventListener('click', async () => {
      const md = buildMarkdownSummary();
      if (window.MonoAndroidBridge && window.MonoAndroidBridge.copyText) {
        window.MonoAndroidBridge.copyText(md);
        showToast('已复制本周期 Markdown 总结');
        return;
      }
      try {
        await navigator.clipboard.writeText(md);
        showToast('已复制本周期 Markdown 总结');
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = md;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('已复制本周期总结文本');
      }
    });

    // Data Modal
    document.getElementById('btn-data-modal').addEventListener('click', openDataModal);
    document.getElementById('btn-close-modal').addEventListener('click', () => {
      document.getElementById('data-modal').classList.add('hidden');
    });
    document.getElementById('btn-export-json').addEventListener('click', exportJsonBackup);
    document.getElementById('input-import-json').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        importJsonBackup(e.target.files[0]);
        e.target.value = '';
      }
    });
    document.getElementById('btn-load-demo').addEventListener('click', () => {
      if (!confirm('载入示例数据将覆盖当前本地记录，确认继续？')) return;
      seedDemoData();
      document.getElementById('data-modal').classList.add('hidden');
      switchTab(state.activeTab);
      showToast('已载入示例数据');
    });
    document.getElementById('btn-clear-all').addEventListener('click', () => {
      if (!confirm('确认清空全部专注记录和日记？此操作不可撤销。')) return;
      state.sessions = [];
      state.journals = [];
      localStorage.setItem(STORAGE_KEYS.SEEDED, '1');
      saveSessions();
      saveJournals();
      document.getElementById('data-modal').classList.add('hidden');
      switchTab(state.activeTab);
      showToast('已清空所有数据');
    });

    // Keep timer display accurate when switching back from background tab
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.timer.status === 'running') {
        tickTimer();
      }
    });
  }

  // ==================== Init ====================
  function init() {
    loadStorage();
    applyTheme();
    updateStatusBarClock();
    setInterval(updateStatusBarClock, 15000);
    bindEvents();
    renderFocusView();
    renderMoodSelector();

    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init();
})();
