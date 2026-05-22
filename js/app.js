/* ============================================================
   TO DO LIFE DASHBOARD — app.js
   Single JS file. Vanilla JS, no frameworks.
   Sections:
     1. Storage helpers
     2. Toast
     3. Theme
     4. Greeting / Clock
     5. Settings modal
     6. Focus Timer
     7. To-Do List
     8. Quick Links
     9. Init
   ============================================================ */

'use strict';

/* ── 1. Storage helpers ───────────────────────────────────── */

const Storage = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      console.warn('localStorage write failed for key:', key);
    }
  },
};

/* ── 2. Toast ─────────────────────────────────────────────── */

const Toast = (() => {
  // Create container once
  const container = document.createElement('div');
  container.id = 'toast-container';
  document.body.appendChild(container);

  function show(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    // Remove after animation completes (~2.5 s)
    setTimeout(() => el.remove(), 2600);
  }

  return { show };
})();

/* ── 3. Theme ─────────────────────────────────────────────── */

const Theme = (() => {
  const html = document.documentElement;
  const btn  = document.getElementById('btn-theme');
  const KEY  = 'tdl_theme';

  function apply(theme) {
    html.setAttribute('data-theme', theme);
    btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    btn.title = theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode';
  }

  function init() {
    const saved = Storage.get(KEY, 'light');
    apply(saved);

    btn.addEventListener('click', () => {
      const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      apply(next);
      Storage.set(KEY, next);
    });
  }

  return { init };
})();

/* ── 4. Greeting / Clock ──────────────────────────────────── */

const Clock = (() => {
  const greetingEl = document.getElementById('greeting-text');
  const datetimeEl = document.getElementById('datetime-text');

  const DAYS   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const MONTHS = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];

  function getGreeting(hour) {
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    if (hour < 21) return 'Good evening';
    return 'Good night';
  }

  function tick() {
    const now  = new Date();
    const hour = now.getHours();
    const min  = String(now.getMinutes()).padStart(2, '0');
    const sec  = String(now.getSeconds()).padStart(2, '0');

    const name = Storage.get('tdl_name', '');
    const nameStr = name ? `, ${name}` : '';
    greetingEl.textContent = `${getGreeting(hour)}${nameStr}`;

    const day   = DAYS[now.getDay()];
    const date  = now.getDate();
    const month = MONTHS[now.getMonth()];
    const year  = now.getFullYear();
    const timeStr = `${String(hour).padStart(2,'0')}.${min}.${sec}`;

    datetimeEl.innerHTML =
      `<span class="datetime-daydate">` +
        `<span class="datetime-day">${day}</span>` +
        `<span class="datetime-date">${date} ${month} ${year}</span>` +
      `</span>` +
      `<span class="datetime-time">${timeStr}</span>`;
  }

  function init() {
    tick();
    setInterval(tick, 1000);
  }

  return { init, refresh: tick };
})();

/* ── 5. Settings modal ────────────────────────────────────── */

const Settings = (() => {
  const modal        = document.getElementById('settings-modal');
  const btnOpen      = document.getElementById('btn-settings');
  const btnClose     = document.getElementById('btn-close-modal');
  const btnSave      = document.getElementById('btn-save-settings');
  const btnCancel    = document.getElementById('btn-cancel-settings');
  const nameInput    = document.getElementById('setting-name');
  const pomodoroInput = document.getElementById('setting-pomodoro');

  function open() {
    nameInput.value     = Storage.get('tdl_name', '');
    pomodoroInput.value = Storage.get('tdl_pomodoro_min', 25);
    modal.hidden = false;
    nameInput.focus();
  }

  function close() {
    modal.hidden = true;
  }

  function save() {
    const name = nameInput.value.trim();
    const mins = parseInt(pomodoroInput.value, 10);

    if (isNaN(mins) || mins < 1 || mins > 120) {
      Toast.show('Pomodoro duration must be between 1 and 120 minutes.');
      return;
    }

    Storage.set('tdl_name', name);
    Storage.set('tdl_pomodoro_min', mins);

    // Notify timer to update its duration if not running
    document.dispatchEvent(new CustomEvent('settings:saved', { detail: { mins } }));
    Clock.refresh();
    close();
    Toast.show('Settings saved.');
  }

  function init() {
    btnOpen.addEventListener('click', open);
    btnClose.addEventListener('click', close);
    btnCancel.addEventListener('click', close);
    btnSave.addEventListener('click', save);

    // Close on backdrop click
    modal.querySelector('.modal__backdrop').addEventListener('click', close);

    // Close on Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) close();
    });
  }

  return { init };
})();

/* ── 6. Focus Timer ───────────────────────────────────────── */

const Timer = (() => {
  const card      = document.querySelector('.card--timer');
  const display   = document.getElementById('timer-display');
  const labelEl   = document.getElementById('timer-label');
  const titleEl   = document.getElementById('timer-card-title');
  const presetsEl = document.getElementById('timer-presets');
  const btnStart  = document.getElementById('btn-start');
  const btnStop   = document.getElementById('btn-stop');
  const btnReset  = document.getElementById('btn-reset');
  const tabs      = document.querySelectorAll('.timer__tab');
  const presets   = document.querySelectorAll('.timer__preset');

  // Preset labels for the timer label
  const PRESET_LABELS = { 25: 'Focus', 15: 'Short Break', 5: 'Long Break' };

  // mode: 'pomodoro' | 'normal'
  let mode           = Storage.get('tdl_timer_mode', 'pomodoro');
  let activeMins     = Storage.get('tdl_pomodoro_preset', 25); // active preset minutes
  let remaining      = 0;
  let startedAt      = null;
  let savedRemaining = 0;
  let intervalId     = null;
  let isRunning      = false;

  function getPresetSeconds(mins) {
    return (parseInt(mins, 10) || 25) * 60;
  }

  function format(secs) {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function getRealRemaining() {
    if (!isRunning || startedAt === null) return remaining;
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    return mode === 'pomodoro'
      ? Math.max(0, savedRemaining - elapsed)
      : savedRemaining + elapsed;
  }

  function render() {
    const val = getRealRemaining();
    display.textContent = format(val);
    if (isRunning) {
      document.title = mode === 'pomodoro'
        ? `${format(val)} — Focus`
        : `${format(val)} — Timer`;
    } else {
      document.title = 'To Do Life Dashboard';
    }
  }

  function setRunning(state) {
    isRunning = state;
    card.classList.toggle('is-running', state);
    btnStart.disabled = state;
    btnStop.disabled  = !state;
    if (!state) document.title = 'To Do Life Dashboard';
  }

  function updatePresetsUI() {
    presets.forEach(p => {
      p.classList.toggle('is-active', parseInt(p.dataset.mins, 10) === activeMins);
    });
    labelEl.textContent = PRESET_LABELS[activeMins] || 'Focus Session';
  }

  function updateTabUI() {
    tabs.forEach(t => t.classList.toggle('is-active', t.dataset.mode === mode));
    // Presets only visible in pomodoro mode
    if (mode === 'pomodoro') {
      presetsEl.removeAttribute('hidden');
      titleEl.textContent = 'Focus Timer';
      updatePresetsUI();
    } else {
      presetsEl.setAttribute('hidden', '');
      titleEl.textContent = 'Timer';
      labelEl.textContent = 'Stopwatch';
    }
  }

  function startTick() {
    clearInterval(intervalId);
    intervalId = setInterval(() => {
      const val = getRealRemaining();
      render();
      if (mode === 'pomodoro' && val <= 0) {
        remaining = 0;
        clearInterval(intervalId);
        setRunning(false);
        labelEl.textContent = '✅ Session complete!';
        Toast.show('Focus session complete! Take a break.');
      }
    }, 500);
  }

  function start() {
    if (isRunning) return;
    if (mode === 'pomodoro' && remaining === 0) remaining = getPresetSeconds(activeMins);
    savedRemaining = remaining;
    startedAt = Date.now();
    setRunning(true);
    startTick();
    render();
  }

  function stop() {
    if (!isRunning) return;
    remaining = getRealRemaining();
    clearInterval(intervalId);
    setRunning(false);
    labelEl.textContent = mode === 'pomodoro' ? 'Paused' : 'Stopped';
    render();
  }

  function reset() {
    clearInterval(intervalId);
    setRunning(false);
    startedAt = null;
    if (mode === 'pomodoro') {
      remaining = getPresetSeconds(activeMins);
      updatePresetsUI();
    } else {
      remaining = 0;
      labelEl.textContent = 'Stopwatch';
    }
    render();
  }

  function switchPreset(mins) {
    if (isRunning) stop();
    activeMins = mins;
    Storage.set('tdl_pomodoro_preset', mins);
    remaining = getPresetSeconds(mins);
    updatePresetsUI();
    render();
  }

  function switchMode(newMode) {
    if (newMode === mode) return;
    if (isRunning) stop();
    mode = newMode;
    Storage.set('tdl_timer_mode', mode);
    reset();
    updateTabUI();
  }

  function init() {
    remaining = mode === 'pomodoro' ? getPresetSeconds(activeMins) : 0;
    updateTabUI();
    render();
    btnStop.disabled = true;

    btnStart.addEventListener('click', start);
    btnStop.addEventListener('click', stop);
    btnReset.addEventListener('click', reset);

    tabs.forEach(tab => {
      tab.addEventListener('click', () => switchMode(tab.dataset.mode));
    });

    presets.forEach(btn => {
      btn.addEventListener('click', () => switchPreset(parseInt(btn.dataset.mins, 10)));
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && isRunning) render();
    });

    document.addEventListener('settings:saved', (e) => {
      // settings:saved only updates the custom pomodoro duration, not presets
      if (mode === 'pomodoro' && !isRunning && activeMins === 25) {
        remaining = e.detail.mins * 60;
        render();
      }
    });
  }

  return { init };
})();

/* ── 7. To-Do List ────────────────────────────────────────── */

const TodoList = (() => {
  const listEl      = document.getElementById('todo-list');
  const inputEl     = document.getElementById('todo-input');
  const btnAdd      = document.getElementById('btn-add-todo');
  const sortSelect  = document.getElementById('todo-sort');
  const btnClear    = document.getElementById('btn-clear-done');

  // Edit modal
  const editModal   = document.getElementById('edit-modal');
  const editInput   = document.getElementById('edit-task-input');
  const btnSaveEdit = document.getElementById('btn-save-edit');
  const btnCancelEdit = document.getElementById('btn-cancel-edit');
  const btnCloseEdit  = document.getElementById('btn-close-edit-modal');

  const KEY = 'tdl_todos';
  let tasks = [];
  let editingId = null;

  /* ---- persistence ---- */
  function load()  { tasks = Storage.get(KEY, []); }
  function save()  { Storage.set(KEY, tasks); }

  /* ---- helpers ---- */
  function genId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function isDuplicate(text) {
    return tasks.some(t => t.text.toLowerCase() === text.toLowerCase());
  }

  /* ---- sorting ---- */
  function getSorted() {
    const mode = sortSelect.value;
    const copy = [...tasks];
    if (mode === 'az')   return copy.sort((a, b) => a.text.localeCompare(b.text));
    if (mode === 'za')   return copy.sort((a, b) => b.text.localeCompare(a.text));
    if (mode === 'done') return copy.sort((a, b) => Number(a.done) - Number(b.done));
    return copy; // default: insertion order
  }

  /* ---- render ---- */
  function render() {
    listEl.innerHTML = '';
    const sorted = getSorted();

    if (sorted.length === 0) {
      const empty = document.createElement('li');
      empty.style.cssText = 'text-align:center;color:var(--color-text-muted);font-size:.85rem;padding:20px 0;';
      empty.textContent = 'No tasks yet. Add one above!';
      listEl.appendChild(empty);
      return;
    }

    sorted.forEach(task => {
      const li = document.createElement('li');
      li.className = `todo__item${task.done ? ' is-done' : ''}`;
      li.dataset.id = task.id;

      // Checkbox
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'todo__checkbox';
      cb.checked = task.done;
      cb.setAttribute('aria-label', `Mark "${task.text}" as done`);
      cb.addEventListener('change', () => toggleDone(task.id));

      // Text
      const span = document.createElement('span');
      span.className = 'todo__text';
      span.textContent = task.text;

      // Actions
      const actions = document.createElement('div');
      actions.className = 'todo__actions';

      const btnEdit = document.createElement('button');
      btnEdit.className = 'todo__btn';
      btnEdit.textContent = '✏️';
      btnEdit.setAttribute('aria-label', `Edit task: ${task.text}`);
      btnEdit.addEventListener('click', () => openEdit(task.id));

      const btnDel = document.createElement('button');
      btnDel.className = 'todo__btn todo__btn--delete';
      btnDel.textContent = '🗑️';
      btnDel.setAttribute('aria-label', `Delete task: ${task.text}`);
      btnDel.addEventListener('click', () => deleteTask(task.id));

      actions.appendChild(btnEdit);
      actions.appendChild(btnDel);

      li.appendChild(cb);
      li.appendChild(span);
      li.appendChild(actions);
      listEl.appendChild(li);
    });
  }

  /* ---- actions ---- */
  function addTask() {
    const text = inputEl.value.trim();
    if (!text) { Toast.show('Please enter a task.'); return; }
    if (isDuplicate(text)) { Toast.show('Task already exists.'); return; }

    tasks.push({ id: genId(), text, done: false });
    save();
    render();
    inputEl.value = '';
    inputEl.focus();
  }

  function toggleDone(id) {
    const task = tasks.find(t => t.id === id);
    if (task) { task.done = !task.done; save(); render(); }
  }

  function deleteTask(id) {
    tasks = tasks.filter(t => t.id !== id);
    save();
    render();
  }

  function clearDone() {
    const count = tasks.filter(t => t.done).length;
    if (count === 0) { Toast.show('No completed tasks to clear.'); return; }
    tasks = tasks.filter(t => !t.done);
    save();
    render();
    Toast.show(`Cleared ${count} completed task${count > 1 ? 's' : ''}.`);
  }

  /* ---- edit modal ---- */
  function openEdit(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    editingId = id;
    editInput.value = task.text;
    editModal.hidden = false;
    editInput.focus();
    editInput.select();
  }

  function closeEdit() {
    editModal.hidden = true;
    editingId = null;
  }

  function saveEdit() {
    const text = editInput.value.trim();
    if (!text) { Toast.show('Task cannot be empty.'); return; }

    const task = tasks.find(t => t.id === editingId);
    if (!task) { closeEdit(); return; }

    // Duplicate check (ignore self)
    const duplicate = tasks.some(t => t.id !== editingId && t.text.toLowerCase() === text.toLowerCase());
    if (duplicate) { Toast.show('A task with that name already exists.'); return; }

    task.text = text;
    save();
    render();
    closeEdit();
    Toast.show('Task updated.');
  }

  /* ---- init ---- */
  function init() {
    load();
    render();

    btnAdd.addEventListener('click', addTask);
    inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') addTask(); });
    sortSelect.addEventListener('change', render);
    btnClear.addEventListener('click', clearDone);

    btnSaveEdit.addEventListener('click', saveEdit);
    btnCancelEdit.addEventListener('click', closeEdit);
    btnCloseEdit.addEventListener('click', closeEdit);
    editModal.querySelector('.modal__backdrop').addEventListener('click', closeEdit);
    editInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveEdit(); });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !editModal.hidden) closeEdit();
    });
  }

  return { init };
})();

/* ── 8. Quick Links ───────────────────────────────────────── */

const QuickLinks = (() => {
  const grid       = document.getElementById('links-grid');
  const nameInput  = document.getElementById('link-name-input');
  const urlInput   = document.getElementById('link-url-input');
  const btnAdd     = document.getElementById('btn-add-link');

  const KEY = 'tdl_links';
  let links = [];

  function load() { links = Storage.get(KEY, []); }
  function save() { Storage.set(KEY, links); }

  function genId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function normalizeUrl(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    // Prepend https:// if no protocol given
    if (!/^https?:\/\//i.test(trimmed)) return 'https://' + trimmed;
    return trimmed;
  }

  function isValidUrl(url) {
    try { new URL(url); return true; } catch { return false; }
  }

  function render() {
    grid.innerHTML = '';

    if (links.length === 0) {
      const empty = document.createElement('p');
      empty.style.cssText = 'color:var(--color-text-muted);font-size:.85rem;';
      empty.textContent = 'No links yet. Add your favourites above!';
      grid.appendChild(empty);
      return;
    }

    links.forEach(link => {
      const chip = document.createElement('div');
      chip.className = 'link-chip';
      chip.setAttribute('role', 'group');
      chip.setAttribute('aria-label', link.name);

      const anchor = document.createElement('a');
      anchor.href = link.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = link.name;
      anchor.style.cssText = 'text-decoration:none;color:inherit;';

      const delBtn = document.createElement('button');
      delBtn.className = 'link-chip__delete';
      delBtn.textContent = '✕';
      delBtn.setAttribute('aria-label', `Remove ${link.name}`);
      delBtn.addEventListener('click', (e) => {
        e.preventDefault();
        deleteLink(link.id);
      });

      chip.appendChild(anchor);
      chip.appendChild(delBtn);
      grid.appendChild(chip);
    });
  }

  function addLink() {
    const name = nameInput.value.trim();
    const url  = normalizeUrl(urlInput.value);

    if (!name) { Toast.show('Please enter a label for the link.'); return; }
    if (!url)  { Toast.show('Please enter a URL.'); return; }
    if (!isValidUrl(url)) { Toast.show('Please enter a valid URL.'); return; }

    // Duplicate check by URL
    if (links.some(l => l.url === url)) {
      Toast.show('That URL is already in your Quick Links.'); return;
    }

    links.push({ id: genId(), name, url });
    save();
    render();
    nameInput.value = '';
    urlInput.value  = '';
    nameInput.focus();
  }

  function deleteLink(id) {
    links = links.filter(l => l.id !== id);
    save();
    render();
  }

  function init() {
    load();
    render();

    btnAdd.addEventListener('click', addLink);
    urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addLink(); });
    nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') urlInput.focus(); });
  }

  return { init };
})();

/* ── 9. Init ──────────────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {
  Theme.init();
  Clock.init();
  Settings.init();
  Timer.init();
  TodoList.init();
  QuickLinks.init();
});
