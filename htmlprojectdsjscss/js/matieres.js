
(function () {
  'use strict';

  const esc = Utils.escapeHTML;
  const $ = function (id) { return document.getElementById(id); };

  const PRIORITY_ORDER = { haute: 0, moyenne: 1, basse: 2 };
  const COLUMNS = [['haute', '🔥 Priorité haute'], ['moyenne', '🌤️ Priorité moyenne'], ['basse', '🌱 Priorité basse']];
  const EMOJIS = ['📘', '📐', '🧮', '💻', '🧪', '🧬', '🌍', '📖', '🎨', '⚙️', '🗣️', '🌸'];
  const DEFAULT_EMOJI = '📘';

  let editingSubjectId = null;
  let editingTaskId = null;
  let detailTaskId = null;

 
  function normalize(text) {
    return String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function clean(value) { return value.trim().replace(/\s+/g, ' '); }
  function plural(n, word) { return n + ' ' + word + (n > 1 ? 's' : ''); }

  
  function getProgress(task) {
    if (task.status === 'termine') return 100;
    return Math.min(95, Math.max(0, Number(task.progress) || 0));
  }

  function progressHTML(value, label) {
    return '<p class="progress-label"><span>' + label + '</span><strong>' + value + ' %</strong></p>' +
      '<div class="progress" role="progressbar" aria-label="Progression" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + value + '">' +
      '<span class="progress__bar" style="width:' + value + '%"></span></div>';
  }

  function menuHTML(type, id, name, extra) {
    function item(action, text, css) {
      return '<button type="button" class="' + (css || '') + '" data-action="' + action + '" data-id="' + esc(id) + '">' + text + '</button>';
    }
    return '<div class="menu">' +
      '<button type="button" class="icon-btn" data-menu aria-expanded="false" aria-label="Options de ' + esc(name) + '">⋮</button>' +
      '<div class="menu-list" hidden>' + (extra ? item(extra[0], extra[1]) : '') +
      item('edit-' + type, '✏️ Modifier') + item('delete-' + type, '🗑️ Supprimer', 'danger') +
      '</div></div>';
  }

  function closeMenus() {
    document.querySelectorAll('[data-menu]').forEach(function (button) {
      button.setAttribute('aria-expanded', 'false');
      button.nextElementSibling.hidden = true;
      button.closest('.tile').classList.remove('is-menu-open');
    });
  }

  function setFieldError(input, message) {
    const error = $(input.id + '-error');
    input.classList.toggle('is-invalid', !!message);
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (error) {
      error.textContent = message;
      error.classList.toggle('is-visible', !!message);
    }
  }
  function clearErrors(form) {
    form.querySelectorAll('input, select, textarea').forEach(function (f) { setFieldError(f, ''); });
  }

  
  function renderSubjects() {
    const subjects = Store.getAll('subjects');
    const tasks = Store.getAll('tasks');
    const query = normalize($('subject-search').value.trim());
    const shown = subjects.filter(function (s) { return !query || normalize(s.name).includes(query); });
    $('subject-count').textContent = query ? plural(shown.length, 'matière') + ' trouvée' + (shown.length > 1 ? 's' : '') : '';

    if (subjects.length && !shown.length) {
      $('subject-list').innerHTML = '<li class="empty-state">Aucune matière ne correspond à « ' + esc(query) + ' ».</li>';
      return;
    }
    if (!subjects.length) {
      $('subject-list').innerHTML = '<li class="empty-state">Aucune matière. Cliquez sur « Nouvelle matière » pour commencer 🌸</li>';
      return;
    }
    $('subject-list').innerHTML = shown.map(function (s) {
      const own = tasks.filter(function (t) { return t.subjectId === s.id; });
      const done = own.filter(function (t) { return t.status === 'termine'; }).length;
      const average = own.length ? Math.round(own.reduce(function (sum, t) { return sum + getProgress(t); }, 0) / own.length) : 0;
      return '<li class="tile" style="--subject-color:' + esc(s.color) + '">' +
        '<div class="tile-head"><span class="emoji-badge" aria-hidden="true">' + esc(s.emoji || DEFAULT_EMOJI) + '</span>' +
        menuHTML('subject', s.id, s.name) + '</div>' +
        '<h3><button type="button" class="tile-title" data-action="select-subject" data-id="' + esc(s.id) + '">' + esc(s.name) + '</button></h3>' +
        '<small>' + plural(own.length, 'tâche') + ' · ' + plural(done, 'terminée') + (s.coef ? ' · Coef. ' + esc(s.coef) : '') + '</small>' +
        progressHTML(average, 'Progression') +
        '</li>';
    }).join('');
  }

  function markEmoji(value) {
    $('emoji-picker').querySelectorAll('button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.textContent === value));
    });
  }
  function selectEmoji(emoji) {
    $('subject-emoji').value = emoji;
    markEmoji(emoji);
  }

  function openSubjectForm(subject) {
    editingSubjectId = subject ? subject.id : null;
    $('subject-form').reset();
    clearErrors($('subject-form'));
    $('subject-name').value = subject ? subject.name : '';
    $('subject-color').value = subject ? subject.color : '#d98baa';
    $('subject-coef').value = subject && subject.coef ? subject.coef : '';
    selectEmoji(subject && subject.emoji ? subject.emoji : DEFAULT_EMOJI);
    $('subject-form-title').textContent = subject ? 'Modifier la matière' : 'Nouvelle matière';
    $('subject-submit').textContent = subject ? 'Enregistrer' : 'Ajouter la matière';
    $('subject-modal').showModal();
    $('subject-name').focus();
  }

  function onSubjectSubmit(event) {
    event.preventDefault();
    clearErrors($('subject-form'));
    const name = clean($('subject-name').value);
    const coefRaw = $('subject-coef').value.trim();
    const coef = coefRaw === '' ? null : Number(coefRaw);
    let valid = true;
    function fail(id, message) { setFieldError($(id), message); valid = false; }

    if (name.length < 2) fail('subject-name', 'Le nom doit contenir au moins 2 caractères.');
    else if (Store.getAll('subjects').some(function (s) { return s.id !== editingSubjectId && normalize(s.name) === normalize(name); })) {
      fail('subject-name', 'Cette matière existe déjà.');
    }
    if ($('subject-coef').validity.badInput || (coef !== null && (!Number.isInteger(coef) || coef < 1 || coef > 10))) {
      fail('subject-coef', 'Entier entre 1 et 10.');
    }
    if (!valid) return;

    const data = { name: name, color: $('subject-color').value, coef: coef, emoji: $('subject-emoji').value.trim() || DEFAULT_EMOJI };
    if (editingSubjectId) Store.update('subjects', editingSubjectId, data);
    else Store.add('subjects', data);
    $('subject-modal').close();
    Utils.showToast(editingSubjectId ? 'Matière modifiée.' : 'Matière ajoutée.');
    refreshAll();
  }

  function deleteSubject(subject) {
    const count = Store.getAll('tasks').filter(function (t) { return t.subjectId === subject.id; }).length;
    Utils.confirmAction('Supprimer la matière « ' + subject.name + ' » et ses tâches (' + count + ') ?').then(function (ok) {
      if (!ok) return;
      Store.removeSubject(subject.id);
      Utils.showToast('Matière supprimée.', 'info');
      refreshAll();
    });
  }

  function onSubjectClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const subject = Store.getById('subjects', button.dataset.id);
    if (!subject) return;
    if (button.dataset.action === 'edit-subject') openSubjectForm(subject);
    else if (button.dataset.action === 'delete-subject') deleteSubject(subject);
    else location.hash = 'taches/' + encodeURIComponent(subject.id);
  }

  /* ---------- Tâches ---------- */
  function populateSubjectSelects() {
    const subjects = Store.getAll('subjects');
    [['task-subject', 'Choisir une matière']].forEach(function (pair) {
      const select = $(pair[0]);
      const previous = select.value;
      select.innerHTML = '<option value="">' + pair[1] + '</option>' + subjects.map(function (s) {
        return '<option value="' + esc(s.id) + '">' + esc((s.emoji || DEFAULT_EMOJI) + ' ' + s.name) + '</option>';
      }).join('');
      if (subjects.some(function (s) { return s.id === previous; })) select.value = previous;
    });
  }

  function filteredTasks() {
    const query = normalize($('filter-search').value.trim());
    const subjectId = $('filter-subject').value;
    const priority = $('filter-priority').value;
    const status = $('filter-status').value;
    const sort = $('filter-sort').value;
    return Store.getAll('tasks').filter(function (t) {
      return (!subjectId || t.subjectId === subjectId) &&
        (!priority || t.priority === priority) &&
        (!status || t.status === status) &&
        (!query || normalize(t.title + ' ' + (t.description || '')).includes(query));
    }).sort(function (a, b) {
      if (sort === 'priority') return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.dueDate.localeCompare(b.dueDate);
      return sort === 'due-desc' ? b.dueDate.localeCompare(a.dueDate) : a.dueDate.localeCompare(b.dueDate);
    });
  }

  function dueText(task) {
    const date = Utils.formatDate(task.dueDate);
    if (task.status === 'termine') return '✅ ' + date;
    const days = Utils.daysUntil(task.dueDate);
    if (days < 0) return '⚠️ ' + date + ' (en retard)';
    if (days === 0) return "⏰ Aujourd'hui";
    if (days === 1) return '⏰ Demain';
    return '📅 ' + date + ' (dans ' + days + ' j)';
  }

  function taskHTML(task) {
    const s = Store.getById('subjects', task.subjectId) || { name: 'Sans matière', color: '#d98baa' };
    const done = task.status === 'termine';
    const days = Utils.daysUntil(task.dueDate);
    const late = !done && days < 0;
    const soon = !done && days >= 0 && days <= 2;
    return '<article class="tile task' + (late ? ' is-late' : '') + (done ? ' is-done' : '') + '" style="--subject-color:' + esc(s.color) + '">' +
      '<div class="tile-head">' +
        '<button type="button" class="check" data-action="toggle-task" data-id="' + esc(task.id) + '" aria-pressed="' + done + '" aria-label="' + (done ? 'Rouvrir' : 'Terminer') + ' la tâche ' + esc(task.title) + '">' + (done ? '✓' : '') + '</button>' +
        '<h4><button type="button" class="tile-title" data-action="show-task" data-id="' + esc(task.id) + '">' + esc(task.title) + '</button></h4>' +
        menuHTML('task', task.id, task.title, ['toggle-task', done ? '↩️ Rouvrir' : '✅ Terminer']) +
      '</div>' +
      (task.description ? '<p class="task-desc">' + esc(task.description) + '</p>' : '') +
      '<div class="task-meta">' +
        (!$('filter-subject').value ? '<span class="chip-subject">' + esc((s.emoji || DEFAULT_EMOJI) + ' ' + s.name) + '</span>' : '') +
        '<span class="chip-due' + (late ? ' is-late' : soon ? ' is-soon' : '') + '">' + dueText(task) + '</span>' +
        '<span class="chip-time">⏱ ' + Utils.formatMinutes(task.estimatedMinutes) + '</span>' +
      '</div>' +
      progressHTML(getProgress(task), done ? 'Terminée' : 'En cours') +
      '</article>';
  }

  function syncTabs() {
    const id = $('filter-subject').value;
    const own = Store.getAll('tasks').filter(function (t) { return !id || t.subjectId === id; });
    const done = countDone(own);
    $('tab-all').textContent = own.length;
    $('tab-todo').textContent = own.length - done;
    $('tab-done').textContent = done;
    document.querySelectorAll('#status-tabs button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.status === $('filter-status').value));
    });
  }

  function renderTasks() {
    const all = Store.getAll('tasks');
    const tasks = filteredTasks();
    syncTabs();
    const priority = $('filter-priority').value;
    $('result-count').textContent = plural(tasks.length, 'tâche') + ' sur ' + all.length;
    $('board').innerHTML = COLUMNS.map(function (column) {
      const list = tasks.filter(function (t) { return t.priority === column[0]; });
      return '<section class="column"' + (priority && priority !== column[0] ? ' hidden' : '') + '>' +
        '<h3><span>' + column[1] + '</span><span>' + list.length + '</span></h3>' +
        (list.length ? list.map(taskHTML).join('') : '<p class="column-empty">Aucune tâche</p>') +
        '</section>';
    }).join('');
  }

  function setFormProgress(value) {
    $('task-progress').value = value;
    $('task-progress-value').textContent = value + ' %';
  }

  function openTaskForm(task) {
    if (!Store.getAll('subjects').length) {
      Utils.showToast("Créez d'abord une matière.", 'info');
      openSubjectForm();
      return;
    }
    editingTaskId = task ? task.id : null;
    $('task-form').reset();
    clearErrors($('task-form'));
    $('task-subject').value = task ? task.subjectId : $('filter-subject').value;
    $('task-title').value = task ? task.title : '';
    $('task-description').value = task ? task.description || '' : '';
    $('task-priority').value = task ? task.priority : 'moyenne';
    $('task-status').value = task ? task.status : 'a-faire';
    if (task) $('task-due').removeAttribute('min');
    else $('task-due').min = Utils.todayISO();
    $('task-due').value = task ? task.dueDate : '';
    $('task-duration').value = task ? task.estimatedMinutes : '';
    setFormProgress(task ? getProgress(task) : 0);
    $('task-form-title').textContent = task ? 'Modifier la tâche' : 'Nouvelle tâche';
    $('task-submit').textContent = task ? 'Enregistrer' : 'Ajouter la tâche';
    $('task-modal').showModal();
  }

  function onTaskSubmit(event) {
    event.preventDefault();
    clearErrors($('task-form'));
    const title = clean($('task-title').value);
    const due = $('task-due').value;
    const duration = Number($('task-duration').value);
    const status = $('task-status').value;
    let valid = true;
    function fail(id, message) { setFieldError($(id), message); valid = false; }

    if (!$('task-subject').value) fail('task-subject', 'Choisissez une matière.');
    if (title.length < 3) fail('task-title', 'Le titre doit contenir au moins 3 caractères.');
    if (!due) fail('task-due', "L'échéance est obligatoire.");
    else if (!editingTaskId && due < Utils.todayISO()) fail('task-due', "L'échéance ne peut pas être dans le passé.");
    if (!Number.isInteger(duration) || duration < 5 || duration > 600) fail('task-duration', 'Entier entre 5 et 600 minutes.');
    if (!valid) return;

    const data = {
      subjectId: $('task-subject').value, title: title, description: $('task-description').value.trim(),
      priority: $('task-priority').value, status: status, dueDate: due,
      estimatedMinutes: duration, progress: status === 'termine' ? 100 : Number($('task-progress').value)
    };
    if (editingTaskId) Store.update('tasks', editingTaskId, data);
    else Store.add('tasks', data);
    $('task-modal').close();
    Utils.showToast(editingTaskId ? 'Tâche modifiée.' : 'Tâche ajoutée.');
    refreshAll();
  }

  function showTask(task) {
    detailTaskId = task.id;
    const s = Store.getById('subjects', task.subjectId);
    $('detail-title').textContent = task.title;
    $('detail-body').innerHTML =
      '<p><strong>' + esc(s ? (s.emoji || DEFAULT_EMOJI) + ' ' + s.name : 'Sans matière') + '</strong></p>' +
      '<p>' + esc(task.description || 'Aucune description.') + '</p>' +
      '<p>Priorité : ' + esc(task.priority) + '<br>' + dueText(task) + '<br>Durée estimée : ' + Utils.formatMinutes(task.estimatedMinutes) + '</p>';
    $('detail-progress').value = getProgress(task);
    $('detail-progress-value').textContent = getProgress(task) + ' %';
    $('detail-modal').showModal();
  }

  function onTaskClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const task = Store.getById('tasks', button.dataset.id);
    if (!task) return;
    const action = button.dataset.action;
    if (action === 'show-task') showTask(task);
    else if (action === 'edit-task') openTaskForm(task);
    else if (action === 'toggle-task') {
      const done = task.status !== 'termine';
      Store.update('tasks', task.id, { status: done ? 'termine' : 'a-faire', progress: done ? 100 : 0 });
      Utils.showToast(done ? 'Bravo, tâche terminée ! 🎉' : 'Tâche rouverte.');
      refreshAll();
    } else if (action === 'delete-task') {
      Utils.confirmAction('Supprimer la tâche « ' + task.title + ' » ?').then(function (ok) {
        if (!ok) return;
        Store.removeTask(task.id);
        Utils.showToast('Tâche supprimée.', 'info');
        refreshAll();
      });
    }
  }

  /* ---------- Navigation entre les deux écrans ---------- */
  // Adresses : matieres.html (matières), #taches (toutes les tâches), #taches/<id> (une matière)
  function clearFilters() {
    ['filter-search', 'filter-priority', 'filter-status'].forEach(function (id) { $(id).value = ''; });
    $('filter-sort').value = 'due-asc';
  }

  function updateTasksTitle() {
    const id = $('filter-subject').value;
    const s = Store.getById('subjects', id);
    const tasks = Store.getAll('tasks').filter(function (t) { return !id || t.subjectId === id; });
    const done = countDone(tasks);
    $('titre-taches').textContent = s ? (s.emoji || DEFAULT_EMOJI) + ' ' + s.name : 'Toutes les tâches';
    $('view-todo').textContent = tasks.length - done;
    $('view-done').textContent = done;
    $('view-late').textContent = tasks.filter(function (t) { return t.status !== 'termine' && Utils.daysUntil(t.dueDate) < 0; }).length;
    $('view-progress').innerHTML = '<b>' + averageProgress(tasks) + ' %</b> réalisé';
  }

  function showView() {
    if (location.hash === '#contenu') return; // lien d'évitement
    const parts = location.hash.slice(1).split('/');
    const onTasks = parts[0] === 'taches';
    $('view-subjects').hidden = onTasks;
    $('view-tasks').hidden = !onTasks;
    document.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
    if (onTasks) {
      clearFilters();
      $('filter-subject').value = parts[1] ? decodeURIComponent(parts[1]) : '';
      if (!Store.getById('subjects', $('filter-subject').value)) $('filter-subject').value = '';
      renderTasks();
      updateTasksTitle();
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* ---------- En-têtes : chiffres clés et phrases ---------- */
  function averageProgress(tasks) {
    if (!tasks.length) return 0;
    return Math.round(tasks.reduce(function (sum, t) { return sum + getProgress(t); }, 0) / tasks.length);
  }
  function countDone(tasks) {
    return tasks.filter(function (t) { return t.status === 'termine'; }).length;
  }
  function renderStats() {
    const tasks = Store.getAll('tasks');
    $('stat-subjects').textContent = Store.getAll('subjects').length;
    $('stat-tasks').textContent = tasks.length;
    $('stat-done').textContent = countDone(tasks);
    $('stat-progress').textContent = averageProgress(tasks) + ' %';
  }
  /* ---------- Initialisation ---------- */
  function refreshAll() {
    populateSubjectSelects();
    renderStats();
    renderSubjects();
    renderTasks();
    updateTasksTitle();
  }

  document.addEventListener('DOMContentLoaded', function () {
    Store.init();

    EMOJIS.forEach(function (emoji) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = emoji;
      button.addEventListener('click', function () { selectEmoji(emoji); });
      $('emoji-picker').appendChild(button);
    });
    $('subject-emoji').addEventListener('input', function () { markEmoji(this.value); });

    refreshAll();

    const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    document.querySelectorAll('[data-today]').forEach(function (el) { el.textContent = today; });

    $('open-subject').addEventListener('click', function () { openSubjectForm(); });
    $('open-task').addEventListener('click', function () { openTaskForm(); });
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { b.closest('dialog').close(); });
    });

    // Menus à 3 points : un seul ouvert à la fois.
    document.addEventListener('click', function (event) {
      const button = event.target.closest('[data-menu]');
      const wasOpen = button && button.getAttribute('aria-expanded') === 'true';
      closeMenus();
      if (button && !wasOpen) {
        button.setAttribute('aria-expanded', 'true');
        button.nextElementSibling.hidden = false;
        button.closest('.tile').classList.add('is-menu-open');
      }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenus(); });

    $('subject-list').addEventListener('click', onSubjectClick);
    $('board').addEventListener('click', onTaskClick);
    $('subject-form').addEventListener('submit', onSubjectSubmit);
    $('task-form').addEventListener('submit', onTaskSubmit);

    $('task-progress').addEventListener('input', function () {
      setFormProgress(this.value);
      $('task-status').value = this.value === '100' ? 'termine' : 'a-faire';
    });
    $('task-status').addEventListener('change', function () {
      if (this.value === 'termine') setFormProgress(100);
      else if ($('task-progress').value === '100') setFormProgress(0);
    });

    $('detail-progress').addEventListener('input', function () {
      const value = Number(this.value);
      $('detail-progress-value').textContent = value + ' %';
      Store.update('tasks', detailTaskId, { progress: value, status: value === 100 ? 'termine' : 'a-faire' });
      refreshAll();
    });

    $('filter-search').addEventListener('input', renderTasks);
    ['filter-priority', 'filter-sort'].forEach(function (id) {
      $(id).addEventListener('change', renderTasks);
    });
    $('status-tabs').addEventListener('click', function (event) {
      const button = event.target.closest('button');
      if (!button) return;
      $('filter-status').value = button.dataset.status;
      renderTasks();
    });
    $('subject-search').addEventListener('input', renderSubjects);
    $('filter-reset').addEventListener('click', function () {
      clearFilters();
      renderTasks();
    });

    window.addEventListener('hashchange', showView);
    showView();
  });
})();