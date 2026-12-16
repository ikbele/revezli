/* ==========================================================================
   dashboard.js — Tableau de bord (index.html)
   - Calcule les indicateurs à partir des tâches stockées
   - Affiche alertes d'échéance, tâches prioritaires, prochaines échéances
   - Met à jour la barre de progression globale
   Dépend de : data.js, storage.js, common.js
   ========================================================================== */

(function () {
  'use strict';

  const PRIORITY_ORDER = { haute: 0, moyenne: 1, basse: 2 };
  const PRIORITY_LABEL = { haute: 'Haute', moyenne: 'Moyenne', basse: 'Basse' };
  const MAX_ITEMS = 5; // nombre de tâches affichées par liste
  const esc = Utils.escapeHTML;

  /* ---------- Données ---------- */

  function loadData() {
    const subjects = {};
    Store.getAll('subjects').forEach(function (s) { subjects[s.id] = s; });
    return { subjects: subjects, tasks: Store.getAll('tasks') };
  }

  function isPending(task) { return task.status !== 'termine'; }

  /* ---------- Calcul des indicateurs ---------- */

  function computeStats(tasks) {
    const pending = tasks.filter(isPending);
    return {
      total: tasks.length,
      todo: pending.length,
      done: tasks.length - pending.length,
      late: pending.filter(function (t) { return Utils.deadlineState(t.dueDate, t.status) === 'late'; }),
      soon: pending.filter(function (t) { return Utils.deadlineState(t.dueDate, t.status) === 'soon'; })
    };
  }

  /* ---------- Affichage : indicateurs et progression ---------- */

  function renderStats(stats) {
    document.getElementById('stat-todo').textContent = stats.todo;
    document.getElementById('stat-done').textContent = stats.done;
    document.getElementById('stat-late').textContent = stats.late.length;
    document.getElementById('stat-soon').textContent = stats.soon.length;
  }

  function renderProgress(stats) {
    const percent = stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100);
    const label = stats.done + (stats.done > 1 ? ' tâches terminées' : ' tâche terminée') + ' sur ' + stats.total;

    document.getElementById('progress-text').textContent = label;
    document.getElementById('progress-percent').textContent = percent + ' %';
    document.getElementById('progress-bar').style.width = percent + '%';
    document.getElementById('progress').setAttribute('aria-valuenow', String(percent));
  }

  /* ---------- Affichage : alertes d'échéance ---------- */

  const MAX_TITLES = 3; // titres cités dans une alerte (les autres sont résumés)

  function titlesList(tasks) {
    const shown = tasks.slice(0, MAX_TITLES).map(function (t) { return '« ' + esc(t.title) + ' »'; }).join(', ');
    const rest = tasks.length - MAX_TITLES;
    return shown + (rest > 0 ? ' et ' + rest + (rest > 1 ? ' autres' : ' autre') : '');
  }

  const ICON_ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2L12 3z"/><path d="M12 10v4M12 17.5h.01"/></svg>';
  const ICON_CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const ICON_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>';

  function renderAlerts(stats) {
    const container = document.getElementById('alerts');
    let html = '';

    if (stats.late.length > 0) {
      html += '<div class="notice notice--late">' + ICON_ALERT + '<div><strong>' +
        stats.late.length + (stats.late.length > 1 ? ' tâches en retard' : ' tâche en retard') +
        '</strong> : ' + titlesList(stats.late) + '</div></div>';
    }
    if (stats.soon.length > 0) {
      html += '<div class="notice notice--soon">' + ICON_CLOCK + '<div><strong>' +
        stats.soon.length + (stats.soon.length > 1 ? ' échéances dans les 3 jours' : ' échéance dans les 3 jours') +
        '</strong> : ' + titlesList(stats.soon) + '</div></div>';
    }
    if (html === '') {
      html = '<div class="notice notice--ok">' + ICON_OK + '<div>Aucune échéance urgente pour le moment.</div></div>';
    }
    container.innerHTML = html;
  }

  /* ---------- Affichage : progression par matière ---------- */

  function renderSubjectProgress(tasks, subjects) {
    const list = Object.keys(subjects).map(function (id) { return subjects[id]; });
    document.getElementById('subject-progress').innerHTML = list.map(function (subject) {
      const own = tasks.filter(function (t) { return t.subjectId === subject.id; });
      const done = own.filter(function (t) { return !isPending(t); }).length;
      const percent = own.length ? Math.round(done / own.length * 100) : 0;
      return '<li style="--subject-color:' + esc(subject.color) + '">' +
        '<div class="subject-progress__head"><span>' + esc(subjectLabel(subject)) + '</span><span>' + percent + ' %</span></div>' +
        '<div class="subject-progress__bar" aria-hidden="true"><span style="width:' + percent + '%"></span></div>' +
        '<small>' + done + ' / ' + own.length + (own.length > 1 ? ' tâches' : ' tâche') + '</small></li>';
    }).join('');
  }

  /* ---------- Affichage : listes de tâches ---------- */

  function subjectLabel(subject) {
    return subject ? (subject.emoji ? subject.emoji + ' ' : '') + subject.name : 'Sans matière';
  }

  // variant : 'priority' (case à cocher à gauche, badge de priorité) ou 'upcoming' (date à gauche).
  function taskRowHTML(task, subject, variant) {
    const state = Utils.deadlineState(task.dueDate, task.status);
    const rowClass = 'row' + (state === 'late' ? ' row--late' : state === 'soon' ? ' row--soon' : '');
    const dueClass = state === 'late' ? ' is-late' : state === 'soon' ? ' is-soon' : '';
    const id = esc(task.id);

    const check = '<button type="button" class="check" data-action="complete" data-id="' + id +
      '" aria-label="Marquer la tâche « ' + esc(task.title) + ' » comme terminée"></button>';
    const prio = '<span class="prio prio--' + esc(task.priority) + '">' + esc(PRIORITY_LABEL[task.priority] || task.priority) + '</span>';
    const date = Utils.parseISO(task.dueDate);
    const datebox = '<div class="datebox" aria-hidden="true"><b>' + String(date.getDate()).padStart(2, '0') + '</b><span>' +
      date.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '') + '</span></div>';

    const main = '<div><p class="row__title">' + esc(task.title) + '</p>' +
      '<p class="row__meta"><span class="tag" style="--subject-color:' + esc(subject ? subject.color : '#a78a98') + '">' + esc(subjectLabel(subject)) + '</span>' +
      '<span class="row__due' + dueClass + '">' + (variant === 'priority' ? 'Échéance ' : '') + esc(Utils.dueText(task.dueDate)) + '</span>' +
      '<span>' + Utils.formatMinutes(task.estimatedMinutes) + '</span>' +
      (variant === 'upcoming' ? prio : '') + '</p></div>';

    return '<li class="' + rowClass + '">' +
      (variant === 'priority' ? check + main + prio : datebox + main + check) +
    '</li>';
  }

  function renderTaskList(containerId, tasks, subjects, emptyMessage, variant) {
    const container = document.getElementById(containerId);
    if (tasks.length === 0) {
      container.innerHTML = '<li class="empty">' + esc(emptyMessage) + '</li>';
      return;
    }
    container.innerHTML = tasks.map(function (task) {
      return taskRowHTML(task, subjects[task.subjectId], variant);
    }).join('');
  }

  // Tâches non terminées triées par priorité (haute d'abord), puis par échéance.
  function priorityTasks(tasks) {
    return tasks.filter(isPending).sort(function (a, b) {
      const byPriority = (PRIORITY_ORDER[a.priority] || 0) - (PRIORITY_ORDER[b.priority] || 0);
      return byPriority !== 0 ? byPriority : a.dueDate.localeCompare(b.dueDate);
    }).slice(0, MAX_ITEMS);
  }

  // Tâches non terminées dont l'échéance n'est pas dépassée, triées par date.
  function upcomingTasks(tasks) {
    return tasks.filter(function (t) {
      return isPending(t) && Utils.daysUntil(t.dueDate) >= 0;
    }).sort(function (a, b) {
      return a.dueDate.localeCompare(b.dueDate);
    }).slice(0, MAX_ITEMS);
  }

  /* ---------- Rendu global ---------- */

  function render() {
    const data = loadData();
    const stats = computeStats(data.tasks);

    renderStats(stats);
    renderProgress(stats);
    renderAlerts(stats);
    renderSubjectProgress(data.tasks, data.subjects);
    renderTaskList('priority-list', priorityTasks(data.tasks), data.subjects,
      'Aucune tâche en attente. Ajoutez-en depuis la page Matières.', 'priority');
    renderTaskList('upcoming-list', upcomingTasks(data.tasks), data.subjects,
      'Aucune échéance à venir.', 'upcoming');
  }

  /* ---------- Événements ---------- */

  // Délégation : un seul écouteur pour les boutons « Marquer terminée » des deux listes.
  function onListClick(event) {
    const button = event.target.closest('[data-action="complete"]');
    if (!button) return;
    Store.update('tasks', button.dataset.id, { status: 'termine' });
    Utils.showToast('Tâche marquée comme terminée.');
    render();
  }

  function onResetClick() {
    Utils.confirmAction('Toutes vos données seront remplacées par le jeu de démonstration. Continuer ?', 'Réinitialiser')
      .then(function (confirmed) {
        if (!confirmed) return;
        Store.resetDemo();
        Utils.showToast('Données de démonstration rechargées.', 'info');
        render();
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    // Common.js initialise le Store au même événement ; on s'assure qu'il l'est avant le rendu.
    Store.init();
    const label = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    document.getElementById('today-label').textContent = label.charAt(0).toUpperCase() + label.slice(1);
    render();
    document.getElementById('priority-list').addEventListener('click', onListClick);
    document.getElementById('upcoming-list').addEventListener('click', onListClick);
    document.getElementById('reset-demo').addEventListener('click', onResetClick);
  });
})();