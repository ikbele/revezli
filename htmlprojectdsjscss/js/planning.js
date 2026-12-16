

(function () {
  'use strict';

  const esc = Utils.escapeHTML;
  const $ = function (id) { return document.getElementById(id); };

  const CELL_MIN_WIDTH = 100; // largeur minimale d'une colonne de jour (px)
  const HOUR_COL_WIDTH = 64;  // largeur de la colonne des heures (px)
  const DEFAULT_EMOJI = '📘';
  const NARROW = window.matchMedia('(max-width: 700px)');

  // Clé "jour-heure" du créneau en conflit, mise en évidence quelques instants.
  let conflictKey = null;

  /* ---------- Utilitaires ---------- */

  function hourLabel(hour) { return String(hour).padStart(2, '0') + ':00'; }
  function hourRange(hour) { return hourLabel(hour) + ' – ' + hourLabel(hour + 1); }
  function plural(n, word) { return n + ' ' + word + (n > 1 ? 's' : ''); }
  function subjectColor(subject) { return esc(subject ? subject.color : '#a78a98'); }
  function subjectLabel(subject) { return subject ? (subject.emoji || DEFAULT_EMOJI) + ' ' + subject.name : 'Sans matière'; }

  function loadData() {
    const subjects = {};
    const tasks = {};
    Store.getAll('subjects').forEach(function (s) { subjects[s.id] = s; });
    Store.getAll('tasks').forEach(function (t) { tasks[t.id] = t; });
    // Les séances dont la tâche n'existe plus sont ignorées.
    const slots = Store.getAll('slots').filter(function (s) { return tasks[s.taskId]; });
    return { subjects: subjects, tasks: tasks, slots: slots };
  }

  function isLate(task) { return Utils.deadlineState(task.dueDate, task.status) === 'late'; }

  /* ---------- Listes déroulantes et filtres ---------- */

  function populateStaticSelects() {
    $('slot-day').innerHTML = DAYS.map(function (name, index) {
      return '<option value="' + index + '">' + name + '</option>';
    }).join('');
    $('slot-day').value = String(Utils.todayIndex());

    $('slot-hour').innerHTML = HOURS.map(function (hour) {
      return '<option value="' + hour + '">' + hourRange(hour) + '</option>';
    }).join('');

    // Filtre par jour : pastilles (Tous + 7 jours)
    $('day-chips').innerHTML = '<button type="button" data-day="">Tous</button>' + DAYS.map(function (name, index) {
      return '<button type="button" data-day="' + index + '" aria-label="' + name + '">' + name.slice(0, 3) + '.</button>';
    }).join('');
  }

  function syncDayChips() {
    document.querySelectorAll('#day-chips button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.day === $('filter-day').value));
    });
  }

  function populateDynamicSelects() {
    const data = loadData();
    const subjects = Store.getAll('subjects');

    const pending = Object.keys(data.tasks).map(function (id) { return data.tasks[id]; })
      .filter(function (t) { return t.status !== 'termine'; });
    const taskSelect = $('slot-task');
    const previousTask = taskSelect.value;
    taskSelect.innerHTML = '<option value="">Choisir une tâche</option>' + pending.map(function (task) {
      const subject = data.subjects[task.subjectId];
      return '<option value="' + esc(task.id) + '">' + esc((subject ? subject.name + ' — ' : '') + task.title) + '</option>';
    }).join('');
    if (pending.some(function (t) { return t.id === previousTask; })) taskSelect.value = previousTask;

    $('no-task-msg').hidden = pending.length > 0;
    $('slot-submit').disabled = pending.length === 0;

    const filterSelect = $('filter-subject');
    const previousFilter = filterSelect.value;
    filterSelect.innerHTML = '<option value="">Toutes les matières</option>' + subjects.map(function (s) {
      return '<option value="' + esc(s.id) + '">' + esc((s.emoji || DEFAULT_EMOJI) + ' ' + s.name) + '</option>';
    }).join('');
    if (data.subjects[previousFilter]) filterSelect.value = previousFilter;
  }

  /* ---------- En-tête : chiffres clés ---------- */

  function renderHeader() {
    const data = loadData();
    const today = Utils.todayIndex();
    const nowHour = new Date().getHours();
    const tasks = Object.keys(data.tasks).map(function (id) { return data.tasks[id]; });
    const pending = tasks.filter(function (t) { return t.status !== 'termine'; });
    const planned = pending.filter(function (t) {
      return data.slots.some(function (s) { return s.taskId === t.id; });
    }).length;
    const percent = pending.length ? Math.round(planned / pending.length * 100) : 0;
    const todaySlots = data.slots.filter(function (s) { return s.day === today; });
    const next = todaySlots.filter(function (s) { return s.hour >= nowHour; })
      .sort(function (a, b) { return a.hour - b.hour; })[0];
    const lateCount = tasks.filter(isLate).length;

    const label = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    $('today-label').textContent = label.charAt(0).toUpperCase() + label.slice(1);

    $('stat-slots').textContent = data.slots.length;
    $('stat-slots-hint').textContent = data.slots.length + ' h de travail par semaine';
    $('stat-today').textContent = todaySlots.length;
    $('stat-today-hint').textContent = next ? 'Prochaine à ' + hourLabel(next.hour) : (todaySlots.length ? 'Journée terminée' : 'Rien de prévu');
    $('stat-late').textContent = lateCount;
    $('stat-late-hint').textContent = lateCount ? 'À rattraper' : 'Tout est à jour';
    $('stat-planned').textContent = percent + ' %';
    $('stat-planned-bar').style.width = percent + '%';
  }

  /* ---------- Grille hebdomadaire ---------- */

  function cellHTML(day, hour, slot, data, subjectFilter) {
    const task = slot ? data.tasks[slot.taskId] : null;
    let cssClass = 'pcell';
    if (day === Utils.todayIndex()) cssClass += ' pcell--today';
    if (conflictKey === day + '-' + hour) cssClass += ' pcell--conflict';

    // Créneau libre : bouton « + » pour préparer l'ajout d'une séance.
    if (!task) {
      return '<div class="' + cssClass + '">' +
        '<button type="button" class="cell-add" data-action="add" data-day="' + day + '" data-hour="' + hour + '"' +
        ' aria-label="Planifier le ' + DAYS[day].toLowerCase() + ' de ' + hourRange(hour) + '">+</button></div>';
    }

    // Créneau occupé : titre de la tâche et bouton de retrait.
    const subject = data.subjects[task.subjectId];
    if (subjectFilter && task.subjectId !== subjectFilter) cssClass += ' pcell--dim';
    return '<div class="' + cssClass + '">' +
      '<div class="slot' + (task.status === 'termine' ? ' slot--done' : '') + '" style="--subject-color:' + subjectColor(subject) + '" title="' + esc(task.title) + '">' +
        '<span class="slot__title">' + esc(task.title) + '</span>' +
        '<small>' + esc(subject ? subject.name : 'Sans matière') + '</small>' +
        '<button type="button" class="cell-remove" data-action="remove" data-id="' + esc(slot.id) + '"' +
        ' aria-label="Retirer la séance « ' + esc(task.title) + ' » du ' + DAYS[day].toLowerCase() + ' à ' + hourLabel(hour) + '">×</button>' +
      '</div></div>';
  }

  function renderGrid() {
    const data = loadData();
    const dayFilter = $('filter-day').value;
    const subjectFilter = $('filter-subject').value;
    const days = dayFilter === '' ? [0, 1, 2, 3, 4, 5, 6] : [Number(dayFilter)];
    const today = Utils.todayIndex();
    const nowHour = new Date().getHours();
    syncDayChips();

    const byKey = {};
    data.slots.forEach(function (slot) { byKey[slot.day + '-' + slot.hour] = slot; });

    const grid = $('planner');
    grid.style.gridTemplateColumns = HOUR_COL_WIDTH + 'px repeat(' + days.length + ', minmax(' + CELL_MIN_WIDTH + 'px, 1fr))';
    grid.style.minWidth = (HOUR_COL_WIDTH + days.length * CELL_MIN_WIDTH) + 'px';

    let html = '<div class="planner-corner"></div>';
    days.forEach(function (day) {
      html += '<div class="planner-day' + (day === today ? ' planner-day--today' : '') + '">' + DAYS[day] + '</div>';
    });
    HOURS.forEach(function (hour) {
      html += '<div class="planner-hour' + (hour === nowHour ? ' planner-hour--now' : '') + '">' + hourLabel(hour) + '</div>';
      days.forEach(function (day) {
        html += cellHTML(day, hour, byKey[day + '-' + hour], data, subjectFilter);
      });
    });
    grid.innerHTML = html;

    // Compteur : séances visibles (selon les filtres) sur le total.
    const visible = data.slots.filter(function (slot) {
      return days.indexOf(slot.day) !== -1 && (!subjectFilter || data.tasks[slot.taskId].subjectId === subjectFilter);
    });
    $('planner-count').textContent = plural(visible.length, 'séance') + ' affichée' + (visible.length > 1 ? 's' : '') + ' sur ' + data.slots.length;
  }

  /* ---------- Vues « aujourd'hui » et « en retard » ---------- */

  function renderToday() {
    const data = loadData();
    const nowHour = new Date().getHours();
    const slots = data.slots.filter(function (s) { return s.day === Utils.todayIndex(); })
      .sort(function (a, b) { return a.hour - b.hour; });
    $('today-count').textContent = slots.length;

    if (!slots.length) {
      $('today-list').innerHTML = '<li class="empty">Aucune séance prévue aujourd\'hui.<br>Profitez-en pour souffler 🌸</li>';
      $('today-summary').textContent = '';
      return;
    }
    const nextHour = (slots.find(function (s) {
      return s.hour > nowHour && data.tasks[s.taskId].status !== 'termine';
    }) || {}).hour;
    let total = 0;

    $('today-list').innerHTML = slots.map(function (slot) {
      const task = data.tasks[slot.taskId];
      const subject = data.subjects[task.subjectId];
      const done = task.status === 'termine';
      let state = '', badge = '';
      if (done) { state = 'is-done'; badge = '<span class="status status--done">Terminée ✓</span>'; }
      else if (slot.hour === nowHour) { state = 'is-now'; badge = '<span class="status status--now">En cours</span>'; }
      else if (slot.hour === nextHour) { state = 'is-next'; badge = '<span class="status status--next">Prochaine</span>'; }
      else if (slot.hour < nowHour) { state = 'is-past'; badge = '<span class="status">Passée</span>'; }
      if (!done && slot.hour >= nowHour) total += task.estimatedMinutes;

      return '<li class="tl ' + state + '" style="--subject-color:' + subjectColor(subject) + '">' +
        '<div class="tl__time"><b>' + hourLabel(slot.hour) + '</b><span>' + hourLabel(slot.hour + 1) + '</span></div>' +
        '<div class="tl__card"><div>' +
          '<p class="tl__title">' + esc(task.title) + '</p>' +
          '<p class="tl__sub"><span class="tag">' + esc(subjectLabel(subject)) + '</span><span>⏱ ' + Utils.formatMinutes(task.estimatedMinutes) + '</span></p>' +
        '</div>' + badge + '</div>' +
      '</li>';
    }).join('');
    $('today-summary').textContent = total ? 'Temps de travail restant estimé : ' + Utils.formatMinutes(total) : 'Plus de séance à venir aujourd\'hui 🎉';
  }

  function renderLate() {
    const data = loadData();
    const late = Object.keys(data.tasks).map(function (id) { return data.tasks[id]; })
      .filter(isLate).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    $('late-count').textContent = late.length;

    if (!late.length) {
      $('late-list').innerHTML = '<li class="empty">Aucune tâche en retard, bravo ! 🎉</li>';
      return;
    }
    $('late-list').innerHTML = late.map(function (task) {
      const subject = data.subjects[task.subjectId];
      const planned = data.slots.filter(function (s) { return s.taskId === task.id; }).length;
      return '<li class="late" style="--subject-color:' + subjectColor(subject) + '">' +
        '<div>' +
          '<p class="late__title">' + esc(task.title) + '</p>' +
          '<p class="late__meta"><span class="tag">' + esc(subjectLabel(subject)) + '</span>' +
          '<span class="late__due">' + esc(Utils.dueText(task.dueDate)) + '</span>' +
          (planned ? '<span class="status">' + plural(planned, 'séance') + ' planifiée' + (planned > 1 ? 's' : '') + '</span>'
                   : '<span class="status status--warn">Non planifiée</span>') + '</p>' +
        '</div>' +
        '<button type="button" class="btn btn--small" data-action="plan" data-id="' + esc(task.id) + '" aria-label="Planifier la tâche ' + esc(task.title) + '">Planifier</button>' +
      '</li>';
    }).join('');
  }

  /* ---------- Fenêtre d'ajout d'une séance (validation + conflits) ---------- */

  function openSlotForm(preset) {
    preset = preset || {};
    Utils.clearErrors($('slot-form'));
    conflictKey = null;
    if (preset.taskId) $('slot-task').value = preset.taskId;
    $('slot-day').value = String(preset.day !== undefined ? preset.day : Utils.todayIndex());
    if (preset.hour !== undefined) $('slot-hour').value = String(preset.hour);
    $('slot-modal').showModal();
    (preset.taskId ? $('slot-day') : $('slot-task')).focus();
  }

  function validateSlot() {
    const taskInput = $('slot-task');
    const dayInput = $('slot-day');
    const hourInput = $('slot-hour');
    let firstInvalid = null;

    function fail(input, message) {
      Utils.setFieldError(input, message);
      if (!firstInvalid) firstInvalid = input;
    }

    const task = Store.getById('tasks', taskInput.value);
    if (!task || task.status === 'termine') fail(taskInput, 'Choisissez une tâche à planifier.');

    const day = Number(dayInput.value);
    if (!Number.isInteger(day) || day < 0 || day > 6) fail(dayInput, 'Choisissez un jour valide.');

    const hour = Number(hourInput.value);
    if (HOURS.indexOf(hour) === -1) fail(hourInput, 'Choisissez une heure valide.');

    // Contrôle des conflits : un seul créneau par couple (jour, heure).
    if (!firstInvalid) {
      const existing = loadData().slots.find(function (s) { return s.day === day && s.hour === hour; });
      if (existing) {
        fail(hourInput, 'Conflit : le ' + DAYS[day].toLowerCase() + ' de ' + hourRange(hour) +
          ' est déjà occupé par « ' + Store.getById('tasks', existing.taskId).title + ' ».');
        conflictKey = day + '-' + hour;
      }
    }
    return { firstInvalid: firstInvalid, data: { taskId: taskInput.value, day: day, hour: hour } };
  }

  function onSlotSubmit(event) {
    event.preventDefault();
    Utils.clearErrors($('slot-form'));
    conflictKey = null;

    const result = validateSlot();
    if (result.firstInvalid) {
      result.firstInvalid.focus();
      if (conflictKey) {
        renderGrid();
        setTimeout(function () { conflictKey = null; renderGrid(); }, 1500); // retire la mise en évidence
      }
      return;
    }
    Store.add('slots', result.data);
    $('slot-modal').close();
    Utils.showToast('Séance ajoutée au planning.');
    refreshAll();
  }

  /* ---------- Événements ---------- */

  function onGridClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;

    if (button.dataset.action === 'add') {
      openSlotForm({ day: Number(button.dataset.day), hour: Number(button.dataset.hour) });
    } else if (button.dataset.action === 'remove') {
      const slot = Store.getById('slots', button.dataset.id);
      const task = slot ? Store.getById('tasks', slot.taskId) : null;
      const label = task ? '« ' + task.title + ' » du ' + DAYS[slot.day].toLowerCase() + ' à ' + hourLabel(slot.hour) : 'cette séance';

      Utils.confirmAction('Retirer la séance ' + label + ' du planning ?', 'Retirer').then(function (confirmed) {
        if (!confirmed) return;
        Store.remove('slots', button.dataset.id);
        Utils.showToast('Séance retirée.', 'info');
        refreshAll();
      });
    }
  }

  function onLateClick(event) {
    const button = event.target.closest('[data-action="plan"]');
    if (button) openSlotForm({ taskId: button.dataset.id });
  }

  function resetFilters() {
    $('filter-day').value = NARROW.matches ? String(Utils.todayIndex()) : '';
    $('filter-subject').value = '';
    renderGrid();
  }

  function refreshAll() {
    populateDynamicSelects();
    renderHeader();
    renderToday();
    renderLate();
    renderGrid();
  }

  document.addEventListener('DOMContentLoaded', function () {
    Store.init();
    populateStaticSelects();
    // Sur téléphone, on affiche d'abord le jour courant pour une grille lisible.
    $('filter-day').value = NARROW.matches ? String(Utils.todayIndex()) : '';
    refreshAll();

    $('open-slot').addEventListener('click', function () { openSlotForm(); });
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { b.closest('dialog').close(); });
    });
    $('slot-form').addEventListener('submit', onSlotSubmit);
    $('planner').addEventListener('click', onGridClick);
    $('late-list').addEventListener('click', onLateClick);
    $('day-chips').addEventListener('click', function (event) {
      const button = event.target.closest('button');
      if (!button) return;
      $('filter-day').value = button.dataset.day;
      renderGrid();
    });
    $('filter-subject').addEventListener('change', renderGrid);
    $('filter-reset').addEventListener('click', resetFilters);
  });
})();