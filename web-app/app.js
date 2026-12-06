/* =========================================================
   MONO · Focus & Diary
   Offline-First Monochrome Focus Tracker & Journal Engine
   Multi-language: zh-CN, zh-TW, en, ja, ko
   ========================================================= */

(function () {
  'use strict';

  const I18N = window.MONO_I18N;

  const STORAGE_KEYS = {
    FOCUS: 'mono_focus_sessions_v1',
    JOURNALS: 'mono_journals_v1',
    TAGS: 'mono_custom_tags_v1',
    SETTINGS: 'mono_settings_v1',
    SEEDED: 'mono_seeded_v1'
  };

  const DEFAULT_TAGS = ['工作', '学习', '阅读', '写作', '运动', '其他'];
  const MOOD_IDS = ['sunny', 'cloudy', 'rain', 'calm', 'focused', 'thinking'];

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

  // ==================== App State ====================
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
    lang: I18N.detectDefaultLang(),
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

  function t(key, params) {
    return I18N.t(state.lang, key, params);
  }

  function displayTag(rawTag) {
    return I18N.displayTag(state.lang, rawTag);
  }

  function getWeekdayLabel(dateStr) {
    const weekdays = t('weekdays');
    return weekdays[parseLocalDate(dateStr).getDay()];
  }

  function getMoodLabel(moodId) {
    const id = MOOD_IDS.includes(moodId) ? moodId : 'calm';
    return t(`mood_${id}`);
  }

  // ==================== Storage & Seed Data ====================
  function loadStorage() {
    try {
      const settings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
      if (settings.theme === 'dark' || settings.theme === 'light') {
        state.theme = settings.theme;
      }
      if (settings.lang) {
        state.lang = I18N.resolveLang(settings.lang);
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
    localStorage.setItem(
      STORAGE_KEYS.SETTINGS,
      JSON.stringify({ theme: state.theme, lang: state.lang })
    );
  }

  function seedDemoData() {
    const today = toLocalDateStr(new Date());
    const dates = [
      today,
      shiftDateStr(today, -1),
      shiftDateStr(today, -2),
      shiftDateStr(today, -3),
      shiftDateStr(today, -5),
      shiftDateStr(today, -8),
      shiftDateStr(today, -12)
    ];
    const demo = I18N.getDemoData(state.lang, dates);
    state.sessions = demo.sessions.map((item) => ({ id: uid(), ...item }));
    state.journals = demo.journals.map((item) => ({ id: uid(), ...item }));

    localStorage.setItem(STORAGE_KEYS.SEEDED, '1');
    saveSessions();
    saveJournals();
  }

  // ==================== Theme, Language & Toast ====================
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const glyph = document.getElementById('theme-glyph');
    if (glyph) glyph.textContent = state.theme === 'dark' ? '○' : '●';
    if (window.MonoAndroidBridge && window.MonoAndroidBridge.setThemeMode) {
      window.MonoAndroidBridge.setThemeMode(state.theme);
    }
  }

  function renderLanguageSelectors() {
    const currentLangObj =
      I18N.LANGUAGES.find((l) => l.code === state.lang) || I18N.LANGUAGES[0];
    const btnLang = document.getElementById('btn-lang');
    if (btnLang) btnLang.textContent = currentLangObj.short;

    const modalList = document.getElementById('lang-option-list');
    if (modalList) {
      modalList.innerHTML = I18N.LANGUAGES.map((l) => {
        const active = l.code === state.lang ? 'active' : '';
        return `
          <button type="button" class="lang-option-btn ${active}" data-select-lang="${l.code}">
            <span>${escapeHtml(l.name)}</span>
            <span class="lang-option-short mono-num">${escapeHtml(l.short)}</span>
          </button>
        `;
      }).join('');
      modalList.querySelectorAll('[data-select-lang]').forEach((btn) => {
        btn.addEventListener('click', () => {
          setLanguage(btn.dataset.selectLang, true);
          document.getElementById('lang-modal').classList.add('hidden');
        });
      });
    }

    const dataPills = document.getElementById('data-lang-pills');
    if (dataPills) {
      dataPills.innerHTML = I18N.LANGUAGES.map((l) => {
        const active = l.code === state.lang ? 'active' : '';
        return `<button type="button" class="pill-btn ${active}" data-select-lang="${l.code}">${escapeHtml(l.short)}</button>`;
      }).join('');
      dataPills.querySelectorAll('[data-select-lang]').forEach((btn) => {
        btn.addEventListener('click', () => setLanguage(btn.dataset.selectLang, true));
      });
    }
  }

  function applyLanguage() {
    document.documentElement.lang = state.lang;
    document.title = t('appTitle');

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.setAttribute('title', t(el.dataset.i18nTitle));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      el.setAttribute('aria-label', t(el.dataset.i18nAria));
    });

    // Preserve dynamic edit titles if currently editing
    if (state.editingFocusId) {
      document.getElementById('manual-form-title').textContent = t('manualEditTitle');
      document.getElementById('btn-manual-save').textContent = t('updateManualBtn');
    }
    if (state.editingJournalId) {
      document.getElementById('journal-editor-title').textContent = t('journalEditTitle');
      document.getElementById('btn-journal-save').textContent = t('updateJournalBtn');
    }

    const contentVal = document.getElementById('journal-content-input').value;
    document.getElementById('journal-word-count').textContent = t('wordCountUnit', {
      count: countWords(contentVal)
    });

    if (window.MonoAndroidBridge && window.MonoAndroidBridge.setLanguage) {
      window.MonoAndroidBridge.setLanguage(state.lang);
    }

    renderLanguageSelectors();
    renderDateBars();
    renderTagSelectors();
    renderMoodSelector();
    renderTimerUI();
    renderFocusDayList();
    renderJournalDayList();
    if (state.activeTab === 'summary') {
      renderSummary();
    }
    if (!document.getElementById('data-modal').classList.contains('hidden')) {
      updateDataModalStats();
    }
  }

  function setLanguage(langCode, notify) {
    const resolved = I18N.resolveLang(langCode);
    if (state.lang === resolved) return;
    state.lang = resolved;
    saveSettings();
    applyLanguage();
    if (notify) {
      showToast(t('toastLangChanged'));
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
          return `<button type="button" class="tag-pill ${active}" data-tag="${escapeHtml(tag)}">#${escapeHtml(displayTag(tag))}</button>`;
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
    container.innerHTML = MOOD_IDS.map((id) => {
      const active = id === state.selectedMood ? 'active' : '';
      return `<button type="button" class="mood-pill ${active}" data-mood="${id}">${escapeHtml(getMoodLabel(id))}</button>`;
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
    const timer = state.timer;
    if (timer.status === 'running' && timer.startTimestamp !== null) {
      return timer.accumulatedMs + (Date.now() - timer.startTimestamp);
    }
    return timer.accumulatedMs;
  }

  function renderTimerUI() {
    const timer = state.timer;
    const elapsedMs = getCurrentElapsedMs();
    const targetMs = timer.targetMinutes * 60 * 1000;

    const displayEl = document.getElementById('timer-display');
    const progressEl = document.getElementById('timer-progress-fill');
    const statusBadge = document.getElementById('timer-status-label');

    if (timer.kind === 'countdown') {
      const remainingMs = Math.max(0, targetMs - elapsedMs);
      displayEl.textContent = formatClock(Math.ceil(remainingMs / 1000));
      const pct = targetMs > 0 ? Math.min(100, (elapsedMs / targetMs) * 100) : 0;
      progressEl.style.width = `${pct.toFixed(1)}%`;
    } else {
      displayEl.textContent = formatClock(Math.floor(elapsedMs / 1000));
      const cyclePct = (((elapsedMs / 1000) % 60) / 60) * 100;
      progressEl.style.width = timer.status === 'idle' ? '0%' : `${cyclePct.toFixed(1)}%`;
    }

    statusBadge.textContent =
      timer.status === 'running'
        ? t('statusRunning')
        : timer.status === 'paused'
          ? t('statusPaused')
          : t('statusReady');

    const btnStart = document.getElementById('btn-timer-start');
    const btnPause = document.getElementById('btn-timer-pause');
    const btnFinish = document.getElementById('btn-timer-finish');

    if (timer.status === 'idle') {
      btnStart.classList.remove('hidden');
      btnStart.textContent = t('startFocus');
      btnPause.classList.add('hidden');
      btnFinish.classList.add('hidden');
    } else if (timer.status === 'running') {
      btnStart.classList.add('hidden');
      btnPause.classList.remove('hidden');
      btnPause.textContent = t('pauseFocus');
      btnFinish.classList.remove('hidden');
    } else {
      btnStart.classList.remove('hidden');
      btnStart.textContent = t('resumeFocus');
      btnPause.classList.add('hidden');
      btnFinish.classList.remove('hidden');
    }
  }

  function tickTimer() {
    const timer = state.timer;
    if (timer.status !== 'running') return;
    const elapsedMs = getCurrentElapsedMs();
    if (timer.kind === 'countdown' && elapsedMs >= timer.targetMinutes * 60 * 1000) {
      completeTimerSession(true);
      return;
    }
    renderTimerUI();
  }

  function startTimer() {
    const timer = state.timer;
    if (timer.status === 'running') return;
    if (timer.status === 'idle') {
      timer.sessionStartTime = formatHHMM(new Date());
      timer.accumulatedMs = 0;
    }
    timer.startTimestamp = Date.now();
    timer.status = 'running';
    clearInterval(timer.intervalId);
    timer.intervalId = setInterval(tickTimer, 200);
    renderTimerUI();
  }

  function pauseTimer() {
    const timer = state.timer;
    if (timer.status !== 'running') return;
    timer.accumulatedMs += Date.now() - timer.startTimestamp;
    timer.startTimestamp = null;
    timer.status = 'paused';
    clearInterval(timer.intervalId);
    renderTimerUI();
  }

  function resetTimer() {
    const timer = state.timer;
    clearInterval(timer.intervalId);
    timer.intervalId = null;
    timer.status = 'idle';
    timer.startTimestamp = null;
    timer.accumulatedMs = 0;
    timer.sessionStartTime = null;
    renderTimerUI();
  }

  function completeTimerSession(autoCompleted) {
    const timer = state.timer;
    const elapsedMs = getCurrentElapsedMs();
    clearInterval(timer.intervalId);
    timer.intervalId = null;

    let minutes = autoCompleted
      ? timer.targetMinutes
      : Math.round(elapsedMs / 60000);

    if (!autoCompleted && elapsedMs < 30000) {
      if (!confirm(t('confirmUnderOneMin'))) {
        timer.status = 'paused';
        timer.accumulatedMs = elapsedMs;
        timer.startTimestamp = null;
        renderTimerUI();
        return;
      }
      minutes = 1;
    } else {
      minutes = Math.max(1, minutes);
    }

    const titleInput = document.getElementById('timer-task-input');
    const title =
      titleInput.value.trim() ||
      t('defaultFocusTitle', { tag: displayTag(state.timerSelectedTag) });
    const recordDate = toLocalDateStr(new Date());

    state.sessions.push({
      id: uid(),
      date: recordDate,
      startTime: timer.sessionStartTime || formatHHMM(new Date()),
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
    showToast(
      autoCompleted
        ? t('toastAutoCompleted', { min: minutes })
        : t('toastManualCompleted', { min: minutes })
    );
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
    metaEl.textContent = t('dayFocusMeta', {
      dur: formatDuration(totalMin),
      count: daySessions.length
    });

    if (daySessions.length === 0) {
      listEl.innerHTML = `<div class="empty-box">${escapeHtml(t('emptyDayFocus'))}</div>`;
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
                <span class="log-tag">#${escapeHtml(displayTag(s.tag))}</span>
              </div>
              <div class="log-title">${escapeHtml(s.title)}</div>
              ${noteHtml}
            </div>
            <div class="log-item-right">
              <span class="log-duration mono-num">${formatDuration(s.duration)}</span>
              <div class="item-actions">
                <button type="button" class="mini-btn" data-edit-focus="${s.id}">${escapeHtml(t('editBtn'))}</button>
                <button type="button" class="mini-btn" data-del-focus="${s.id}">${escapeHtml(t('deleteBtn'))}</button>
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
    document.getElementById('manual-form-title').textContent = t('manualEditTitle');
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
    document.getElementById('btn-manual-save').textContent = t('updateManualBtn');
  }

  function cancelEditFocus() {
    state.editingFocusId = null;
    document.getElementById('manual-form-title').textContent = t('manualFormTitle');
    document.getElementById('btn-manual-cancel-edit').classList.add('hidden');
    document.getElementById('manual-task-input').value = '';
    document.getElementById('manual-note-input').value = '';
    document.getElementById('manual-duration').value = '45';
    document.getElementById('btn-manual-save').textContent = t('saveManualBtn');
  }

  function saveManualFocus() {
    const title = document.getElementById('manual-task-input').value.trim();
    const startTime = document.getElementById('manual-start-time').value || '09:00';
    const duration = parseInt(document.getElementById('manual-duration').value, 10);
    const note = document.getElementById('manual-note-input').value.trim();

    if (!title) {
      showToast(t('toastEnterTask'));
      return;
    }
    if (!duration || duration < 1 || duration > 1440) {
      showToast(t('toastInvalidDuration'));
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
      showToast(t('toastFocusUpdated'));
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
      showToast(t('toastFocusSaved', { dur: formatDuration(duration) }));
    }
    saveSessions();
    renderFocusDayList();
  }

  function deleteFocus(id) {
    if (!confirm(t('confirmDeleteFocus'))) return;
    state.sessions = state.sessions.filter((s) => s.id !== id);
    if (state.editingFocusId === id) cancelEditFocus();
    saveSessions();
    renderFocusDayList();
    showToast(t('toastDeleted'));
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

    metaEl.textContent = t('entryCountUnit', { count: entries.length });

    if (entries.length === 0) {
      listEl.innerHTML = `<div class="empty-box">${escapeHtml(t('emptyDayJournal'))}</div>`;
      return;
    }

    listEl.innerHTML = entries
      .map((j) => {
        const titleHtml = j.title ? `<div class="journal-title">${escapeHtml(j.title)}</div>` : '';
        return `
          <article class="journal-card">
            <div class="journal-card-head">
              <div class="journal-meta-left">
                <span class="mono-num">${escapeHtml(j.time)}</span>
                <span>${escapeHtml(getMoodLabel(j.mood))}</span>
              </div>
              <div class="item-actions">
                <button type="button" class="mini-btn" data-edit-journal="${j.id}">${escapeHtml(t('editBtn'))}</button>
                <button type="button" class="mini-btn" data-del-journal="${j.id}">${escapeHtml(t('deleteBtn'))}</button>
              </div>
            </div>
            ${titleHtml}
            <div class="journal-body">${escapeHtml(j.content)}</div>
            <div class="journal-foot mono-num">
              <span>${formatDisplayDate(j.date)}</span>
              <span>${escapeHtml(t('wordCountUnit', { count: countWords(j.content) }))}</span>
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
      showToast(t('toastEmptyJournal'));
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
      showToast(t('toastJournalUpdated'));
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
      document.getElementById('journal-word-count').textContent = t('wordCountUnit', { count: 0 });
      showToast(t('toastJournalSaved'));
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
    document.getElementById('journal-editor-title').textContent = t('journalEditTitle');
    document.getElementById('btn-journal-cancel-edit').classList.remove('hidden');
    document.getElementById('journal-title-input').value = entry.title || '';
    document.getElementById('journal-content-input').value = entry.content;
    document.getElementById('journal-word-count').textContent = t('wordCountUnit', {
      count: countWords(entry.content)
    });
    document.getElementById('btn-journal-save').textContent = t('updateJournalBtn');
    document.getElementById('app-main').scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEditJournal() {
    state.editingJournalId = null;
    document.getElementById('journal-editor-title').textContent = t('journalEditorTitle');
    document.getElementById('btn-journal-cancel-edit').classList.add('hidden');
    document.getElementById('journal-title-input').value = '';
    document.getElementById('journal-content-input').value = '';
    document.getElementById('journal-word-count').textContent = t('wordCountUnit', { count: 0 });
    document.getElementById('btn-journal-save').textContent = t('saveJournalBtn');
  }

  function deleteJournal(id) {
    if (!confirm(t('confirmDeleteJournal'))) return;
    state.journals = state.journals.filter((j) => j.id !== id);
    if (state.editingJournalId === id) cancelEditJournal();
    saveJournals();
    renderJournalDayList();
    showToast(t('toastJournalDeleted'));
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
        title: I18N.formatWeekTitle(state.lang, iso.year, iso.week),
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
      title: I18N.formatMonthTitle(state.lang, year, month + 1),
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
    document.getElementById('stat-total-minutes').textContent = t('statTotalMinutes', { min: totalMinutes });
    document.getElementById('stat-session-count').textContent = String(sessionCount);
    document.getElementById('stat-avg-session').textContent = t('statAvgSession', { dur: formatDuration(avgSession) });

    const thirdLabel = document.getElementById('stat-third-label');
    const thirdValue = document.getElementById('stat-third-value');
    const thirdSub = document.getElementById('stat-third-sub');

    if (state.summaryPeriod === 'daily') {
      const longest = sessions.reduce((max, s) => Math.max(max, s.duration), 0);
      const uniqueTags = new Set(sessions.map((s) => s.tag)).size;
      thirdLabel.textContent = t('statLongestSession');
      thirdValue.textContent = formatDuration(longest);
      thirdSub.textContent = t('statUniqueTags', { count: uniqueTags });
    } else {
      const dailyAvg = Math.round(totalMinutes / range.daysCount);
      thirdLabel.textContent = t('statActiveDays');
      thirdValue.textContent = `${activeFocusDays}/${range.daysCount}`;
      thirdSub.textContent = t('statDailyAvg', { dur: formatDuration(dailyAvg) });
    }

    document.getElementById('stat-journal-count').textContent = t('entryCountUnit', { count: journals.length });
    document.getElementById('stat-journal-words').textContent = t('statJournalWords', { count: totalJournalWords });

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
      container.innerHTML = `<div class="empty-box">${escapeHtml(t('emptyPeriodFocusData'))}</div>`;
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
              <span>#${escapeHtml(displayTag(tag))}</span>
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
      titleEl.textContent = t('chartDailyTitle');
      legendEl.textContent = t('chartDailyLegend');
      const hourMinutes = new Array(24).fill(0);
      sessions.forEach((s) => {
        const [h, m] = s.startTime.split(':').map(Number);
        let rem = s.duration;
        let curHour = h;
        const firstHourAvail = 60 - m;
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
      titleEl.textContent = t('chartWeeklyTitle');
      legendEl.textContent = t('chartWeeklyLegend');
      const shortNames = t('weekdaysShort');
      const days = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(range.monday.getFullYear(), range.monday.getMonth(), range.monday.getDate() + i);
        const dStr = toLocalDateStr(d);
        const mins = sessions.filter((s) => s.date === dStr).reduce((a, s) => a + s.duration, 0);
        const hasJournal = journals.some((j) => j.date === dStr);
        days.push({
          dStr,
          label: shortNames[d.getDay()],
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
                <div class="week-bar-col" data-jump-day="${d.dStr}" title="${escapeHtml(t('chartWeeklyBarTip', { date: d.dStr }))}">
                  <span class="week-bar-val mono-num">${d.mins > 0 ? d.mins : ''}</span>
                  <div class="week-bar-track">
                    <div class="week-bar-fill ${zeroCls}" style="height: ${Math.max(2, pct)}%"></div>
                  </div>
                  <span class="week-bar-day">${escapeHtml(d.label)}</span>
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
    titleEl.textContent = t('chartMonthlyTitle');
    legendEl.textContent = t('chartMonthlyLegend');
    const firstDay = new Date(range.year, range.month, 1);
    const startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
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
      const tip = t('heatmapDayTip', {
        date: dStr,
        min: mins,
        journal: hasJ ? t('heatmapHasJournal') : ''
      });
      cellsHtml += `
        <div class="cal-day-cell ${heatCls} ${todayCls}" data-jump-day="${dStr}" title="${escapeHtml(tip)}">
          <span class="mono-num">${dayNum}</span>
          <span class="cal-journal-dot">${hasJ ? '•' : '&nbsp;'}</span>
        </div>
      `;
    }

    const calHeadersHtml = t('calHeaders')
      .map((h) => `<span>${escapeHtml(h)}</span>`)
      .join('');

    bodyEl.innerHTML = `
      <div class="month-cal-header">${calHeadersHtml}</div>
      <div class="month-cal-grid">${cellsHtml}</div>
      <div class="heatmap-legend">
        <span>${escapeHtml(t('heatmapDotNote'))}</span>
        <span class="legend-swatches">
          ${escapeHtml(t('heatmapLess'))}
          <span class="swatch" style="background: var(--bg)"></span>
          <span class="swatch" style="background: var(--heat-1)"></span>
          <span class="swatch" style="background: var(--heat-2)"></span>
          <span class="swatch" style="background: var(--heat-3)"></span>
          <span class="swatch" style="background: var(--heat-4)"></span>
          ${escapeHtml(t('heatmapMore'))}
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
      container.innerHTML = `<div class="empty-box">${escapeHtml(t('emptyPeriodFocus'))}</div>`;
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
              <div class="summary-row-sub">${escapeHtml(t('groupedCountMeta', { tag: displayTag(r.tag), count: r.count }))}</div>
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
              <div class="summary-row-sub mono-num">${datePrefix}${escapeHtml(s.startTime)}-${end} · #${escapeHtml(displayTag(s.tag))}${noteStr}</div>
            </div>
            <div class="summary-row-val mono-num">${formatDuration(s.duration)}</div>
          </div>
        `;
      })
      .join('');
  }

  function renderSummaryJournalList(journals) {
    const container = document.getElementById('summary-journal-list');
    document.getElementById('summary-journal-meta').textContent = t('entryCountUnit', { count: journals.length });

    if (journals.length === 0) {
      container.innerHTML = `<div class="empty-box">${escapeHtml(t('emptyPeriodJournal'))}</div>`;
      return;
    }

    container.innerHTML = journals
      .map((j) => {
        const titleHtml = j.title ? `<div class="journal-title">${escapeHtml(j.title)}</div>` : '';
        return `
          <div class="journal-card">
            <div class="journal-card-head">
              <div class="journal-meta-left mono-num">
                <span>${formatDisplayDate(j.date)} ${escapeHtml(getWeekdayLabel(j.date))}</span>
                <span>${escapeHtml(j.time)}</span>
                <span>${escapeHtml(getMoodLabel(j.mood))}</span>
              </div>
              <span class="mono-num muted-text">${escapeHtml(t('wordCountUnit', { count: countWords(j.content) }))}</span>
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
      state.summaryPeriod === 'daily'
        ? t('periodDaily')
        : state.summaryPeriod === 'weekly'
          ? t('periodWeekly')
          : t('periodMonthly');

    const lines = [];
    lines.push(t('mdHeader', { period: periodName, title: range.title }));
    if (range.sub !== range.title) lines.push(t('mdPeriodLine', { sub: range.sub }));
    lines.push('');
    lines.push(t('mdSec1'));
    lines.push(t('mdTotalTime', { dur: formatDuration(totalMinutes), min: totalMinutes }));
    lines.push(t('mdSessionCount', { count: sessions.length }));
    if (state.summaryPeriod !== 'daily') {
      const activeDays = new Set(sessions.map((s) => s.date)).size;
      const dailyAvg = Math.round(totalMinutes / range.daysCount);
      lines.push(
        t('mdActiveDays', {
          active: activeDays,
          total: range.daysCount,
          avg: formatDuration(dailyAvg)
        })
      );
    }
    lines.push(t('mdJournalCount', { count: journals.length, words: totalWords }));

    const catMap = {};
    sessions.forEach((s) => {
      catMap[s.tag] = (catMap[s.tag] || 0) + s.duration;
    });
    const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    if (catEntries.length > 0) {
      lines.push('');
      lines.push(t('mdSec2'));
      catEntries.forEach(([tag, mins]) => {
        const pct = totalMinutes > 0 ? Math.round((mins / totalMinutes) * 100) : 0;
        lines.push(`- #${displayTag(tag)}：${formatDuration(mins)} (${pct}%)`);
      });
    }

    lines.push('');
    lines.push(t('mdSec3'));
    if (sessions.length === 0) {
      lines.push(t('mdEmptyFocus'));
    } else {
      sessions.forEach((s) => {
        const end = addMinutesToHHMM(s.startTime, s.duration);
        const noteStr = s.note ? ` — ${s.note}` : '';
        lines.push(`- [${s.date} ${s.startTime}-${end}] ${s.title} (#${displayTag(s.tag)}) · ${formatDuration(s.duration)}${noteStr}`);
      });
    }

    lines.push('');
    lines.push(t('mdSec4'));
    if (journals.length === 0) {
      lines.push(t('mdEmptyJournal'));
    } else {
      journals.forEach((j) => {
        const titleStr = j.title ? `「${j.title}」` : '';
        lines.push(`### ${j.date} ${j.time} ${getMoodLabel(j.mood)} ${titleStr}`);
        lines.push(j.content);
        lines.push('');
      });
    }

    return lines.join('\n');
  }

  // ==================== Data Backup & Language Modals ====================
  function updateDataModalStats() {
    const totalFocusMins = state.sessions.reduce((sum, s) => sum + s.duration, 0);
    document.getElementById('modal-db-stats').textContent = t('modalDbStats', {
      sessions: state.sessions.length,
      dur: formatDuration(totalFocusMins),
      journals: state.journals.length
    });
  }

  function openDataModal() {
    updateDataModalStats();
    renderLanguageSelectors();
    document.getElementById('data-modal').classList.remove('hidden');
  }

  function openLangModal() {
    renderLanguageSelectors();
    document.getElementById('lang-modal').classList.remove('hidden');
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
    showToast(t('toastJsonExported'));
  }

  function importJsonBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!Array.isArray(data.sessions) || !Array.isArray(data.journals)) {
          showToast(t('toastInvalidBackup'));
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
        showToast(t('toastBackupRestored'));
      } catch (e) {
        showToast(t('toastJsonParseFail'));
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

    // Language Modal Trigger
    document.getElementById('btn-lang').addEventListener('click', openLangModal);
    document.getElementById('btn-close-lang-modal').addEventListener('click', () => {
      document.getElementById('lang-modal').classList.add('hidden');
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
          showToast(t('toastResetFirst'));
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
          showToast(t('toastRunningReset'));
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
        showToast(t('toastRunningReset'));
        return;
      }
      document.getElementById('custom-minute-box').classList.toggle('hidden');
    });

    document.getElementById('btn-apply-custom-minutes').addEventListener('click', () => {
      const val = parseInt(document.getElementById('custom-minutes-input').value, 10);
      if (!val || val < 1 || val > 600) {
        showToast(t('toastInvalidCustomMin'));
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
      showToast(t('toastTimerReset'));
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
        showToast(t('toastEnterTag'));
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
      showToast(t('toastTagAdded', { tag: val }));
    });

    // Journal Controls
    document.getElementById('journal-content-input').addEventListener('input', (e) => {
      document.getElementById('journal-word-count').textContent = t('wordCountUnit', {
        count: countWords(e.target.value)
      });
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
        showToast(t('toastSummaryCopied'));
        return;
      }
      try {
        await navigator.clipboard.writeText(md);
        showToast(t('toastSummaryCopied'));
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = md;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(t('toastSummaryCopiedPlain'));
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
      if (!confirm(t('confirmLoadDemo'))) return;
      seedDemoData();
      document.getElementById('data-modal').classList.add('hidden');
      switchTab(state.activeTab);
      showToast(t('toastDemoLoaded'));
    });
    document.getElementById('btn-clear-all').addEventListener('click', () => {
      if (!confirm(t('confirmClearAll'))) return;
      state.sessions = [];
      state.journals = [];
      localStorage.setItem(STORAGE_KEYS.SEEDED, '1');
      saveSessions();
      saveJournals();
      document.getElementById('data-modal').classList.add('hidden');
      switchTab(state.activeTab);
      showToast(t('toastAllCleared'));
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
    applyLanguage();

    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init();
})();
