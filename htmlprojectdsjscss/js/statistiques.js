

(function () {
  'use strict';

  const esc = Utils.escapeHTML;
  const $ = function (id) { return document.getElementById(id); };

  const MAX_GOAL_MINUTES = 2400; // 40 h par semaine maximum
  const DEFAULT_EMOJI = '📘';
  const RING_LENGTH = 125.7;     // circonférence du petit cercle (2π × 20)
  let goalsDirty = false;        // true si l'utilisateur a commencé à modifier le formulaire

  /* ======================================================================
     Agrégation
     ====================================================================== */

  function sumMinutes(sessions) {
    return sessions.reduce(function (total, s) { return total + s.minutes; }, 0);
  }

  // Début de la semaine en cours (lundi 00:00, heure locale), en millisecondes.
  function weekStartMs() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - Utils.todayIndex());
    return d.getTime();
  }

  function label(subject) { return (subject.emoji || DEFAULT_EMOJI) + ' ' + subject.name; }

  function percent(part, whole) {
    return whole > 0 ? Math.round((part / whole) * 100) : 0;
  }

  // Calcule les statistiques de chaque matière et les totaux globaux.
  function aggregate() {
    const tasks = Store.getAll('tasks');
    const sessions = Store.getAll('sessions');
    const goals = Store.getSettings().weeklyGoals;
    const weekStart = weekStartMs();

    // Minutes de chaque jour de la semaine (0 = lundi), ventilées par matière.
    const days = [0, 1, 2, 3, 4, 5, 6].map(function () { return { total: 0, by: {} }; });
    sessions.forEach(function (s) {
      const d = new Date(s.endedAt);
      if (d.getTime() < weekStart) return;
      const index = Math.round((new Date(d).setHours(0, 0, 0, 0) - weekStart) / 86400000);
      if (index < 0 || index > 6) return;
      days[index].total += s.minutes;
      days[index].by[s.subjectId] = (days[index].by[s.subjectId] || 0) + s.minutes;
    });

    const rows = Store.getAll('subjects').map(function (subject) {
      const ownTasks = tasks.filter(function (t) { return t.subjectId === subject.id; });
      const ownSessions = sessions.filter(function (s) { return s.subjectId === subject.id; });
      const done = ownTasks.filter(function (t) { return t.status === 'termine'; }).length;

      return {
        subject: subject,
        totalMinutes: sumMinutes(ownSessions),
        weekMinutes: sumMinutes(ownSessions.filter(function (s) { return new Date(s.endedAt).getTime() >= weekStart; })),
        tasksTotal: ownTasks.length,
        tasksDone: done,
        rate: percent(done, ownTasks.length),
        goal: goals[subject.id] > 0 ? goals[subject.id] : 0
      };
    });

    const sum = function (key) { return rows.reduce(function (total, r) { return total + r[key]; }, 0); };
    return {
      rows: rows,
      days: days,
      totalMinutes: sum('totalMinutes'),
      weekMinutes: sum('weekMinutes'),
      goalMinutes: sum('goal'),
      tasksTotal: sum('tasksTotal'),
      tasksDone: sum('tasksDone')
    };
  }

  /* ======================================================================
     Affichage
     ====================================================================== */

  function renderSummary(stats) {
    $('stat-total-time').textContent = Utils.formatMinutes(stats.totalMinutes);
    $('stat-week-time').textContent = Utils.formatMinutes(stats.weekMinutes);
    $('stat-week-hint').textContent = stats.goalMinutes > 0
      ? percent(stats.weekMinutes, stats.goalMinutes) + ' % de l\'objectif (' + Utils.formatMinutes(stats.goalMinutes) + ')'
      : 'aucun objectif défini';
    $('stat-week-bar').style.width = Math.min(100, percent(stats.weekMinutes, stats.goalMinutes)) + '%';
    $('stat-tasks').textContent = stats.tasksDone + ' / ' + stats.tasksTotal;
    const rate = percent(stats.tasksDone, stats.tasksTotal);
    $('stat-rate').textContent = rate + ' %';
    $('stat-rate-ring').style.strokeDashoffset = RING_LENGTH * (1 - rate / 100);

    const start = new Date(weekStartMs());
    const end = new Date(weekStartMs());
    end.setDate(end.getDate() + 6);
    const fmt = function (d, withMonth) { return d.toLocaleDateString('fr-FR', withMonth ? { day: 'numeric', month: 'long' } : { day: 'numeric' }); };
    $('week-label').textContent = 'Semaine du ' + fmt(start, start.getMonth() !== end.getMonth()) + ' au ' + fmt(end, true);
  }

  // Une ligne de graphique : libellé, barre (largeur en %), valeur.
  function barRowHTML(label, color, widthPercent, valueText) {
    return '<div class="bar-row">' +
      '<span class="bar-label" title="' + esc(label) + '">' + esc(label) + '</span>' +
      '<div class="bar-track" aria-hidden="true"><div class="bar-fill" style="width:' + widthPercent + '%;--subject-color:' + esc(color) + '"></div></div>' +
      '<span class="bar-value">' + valueText + '</span>' +
    '</div>';
  }

  function emptyChartHTML() {
    return '<p class="empty">Aucune matière. <a href="matieres.html">Créez-en une</a> pour voir les statistiques.</p>';
  }

  const DAY_LETTERS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

  // Colonnes empilées : une couleur par matière, le jour courant est mis en évidence.
  function renderWeek(stats) {
    const colors = {};
    stats.rows.forEach(function (r) { colors[r.subject.id] = r.subject.color; });
    const max = Math.max.apply(null, stats.days.map(function (d) { return d.total; }));
    const today = Utils.todayIndex();

    $('chart-week').innerHTML = stats.days.map(function (day, index) {
      const segments = Object.keys(day.by).map(function (id) {
        return '<span class="week__seg" style="height:' + percent(day.by[id], day.total) + '%;background:' + esc(colors[id] || '#d98baa') + '"></span>';
      }).join('');
      return '<div class="week__col' + (index === today ? ' is-today' : '') + (index > today ? ' is-future' : '') + '">' +
        '<span class="week__value">' + (day.total ? Utils.formatMinutes(day.total) : '') + '</span>' +
        '<div class="week__track"><div class="week__bar" style="height:' + (max ? Math.max(percent(day.total, max), day.total ? 6 : 0) : 0) + '%">' + segments + '</div></div>' +
        '<span class="week__day">' + DAY_LETTERS[index] + '</span>' +
      '</div>';
    }).join('');
  }

  // Anneau divisé : part du temps total de chaque matière.
  function renderDonut(rows, totalMinutes) {
    if (rows.length === 0 || totalMinutes === 0) {
      $('chart-donut').innerHTML = '<p class="empty">Aucune session pour le moment. <a href="pomodoro.html">Lancez le Pomodoro</a> pour suivre votre temps de travail.</p>';
      $('legend').innerHTML = '';
      return;
    }
    const R = 70, C = 2 * Math.PI * R;
    const used = rows.filter(function (r) { return r.totalMinutes > 0; });
    const gap = used.length > 1 ? 4 : 0;
    let offset = 0;
    const arcs = used.map(function (r) {
      const length = C * r.totalMinutes / totalMinutes;
      const arc = '<circle class="donut__arc" cx="90" cy="90" r="' + R + '" stroke="' + esc(r.subject.color) + '"' +
        ' stroke-dasharray="' + Math.max(length - gap, 0.5) + ' ' + C + '" stroke-dashoffset="' + (-offset) + '"/>';
      offset += length;
      return arc;
    }).join('');

    $('chart-donut').innerHTML = '<div class="donut">' +
      '<svg viewBox="0 0 180 180" aria-hidden="true"><circle class="donut__track" cx="90" cy="90" r="' + R + '"/>' + arcs + '</svg>' +
      '<div class="donut__center"><b>' + Utils.formatMinutes(totalMinutes) + '</b><small>au total</small></div></div>';

    $('legend').innerHTML = rows.map(function (r) {
      return '<li style="--subject-color:' + esc(r.subject.color) + '"><span class="dot" aria-hidden="true"></span>' +
        '<span class="donut-legend__name">' + esc(label(r.subject)) + '</span>' +
        '<span class="donut-legend__time">' + Utils.formatMinutes(r.totalMinutes) + '</span>' +
        '<b>' + percent(r.totalMinutes, totalMinutes) + ' %</b></li>';
    }).join('');
  }

  // Un anneau par matière : taux de tâches terminées.
  function renderRings(rows) {
    if (rows.length === 0) {
      $('chart-rate').innerHTML = emptyChartHTML();
      return;
    }
    const C = 213.6; // 2π × 34
    $('chart-rate').innerHTML = rows.map(function (r) {
      return '<article class="ringcard" style="--subject-color:' + esc(r.subject.color) + '">' +
        '<div class="ringcard__ring"><svg viewBox="0 0 80 80" aria-hidden="true">' +
          '<circle class="ringcard__track" cx="40" cy="40" r="34"/>' +
          '<circle class="ringcard__bar" cx="40" cy="40" r="34" style="stroke-dashoffset:' + (C * (1 - r.rate / 100)) + '"/></svg>' +
          '<b>' + r.rate + ' %</b></div>' +
        '<p class="ringcard__name" title="' + esc(r.subject.name) + '">' + esc(label(r.subject)) + '</p>' +
        '<p class="ringcard__sub">' + r.tasksDone + ' / ' + r.tasksTotal + ' tâche' + (r.tasksTotal > 1 ? 's' : '') + '</p>' +
      '</article>';
    }).join('');
  }

  function renderDetail(rows) {
    if (rows.length === 0) {
      $('detail-body').innerHTML = '<tr><td colspan="5" class="muted text-center">Aucune donnée à afficher.</td></tr>';
      return;
    }
    $('detail-body').innerHTML = rows.map(function (r) {
      return '<tr>' +
        '<td><span class="tag" style="--subject-color:' + esc(r.subject.color) + '">' + esc(label(r.subject)) + '</span></td>' +
        '<td>' + Utils.formatMinutes(r.totalMinutes) + '</td>' +
        '<td>' + Utils.formatMinutes(r.weekMinutes) + '</td>' +
        '<td>' + r.tasksDone + ' / ' + r.tasksTotal + '</td>' +
        '<td><div class="rate" style="--subject-color:' + esc(r.subject.color) + '"><span>' + r.rate + ' %</span>' +
          '<span class="rate__bar" aria-hidden="true"><span style="width:' + r.rate + '%"></span></span></div></td>' +
      '</tr>';
    }).join('');
  }

  // Comparaison objectif / réalisé : la barre montre le temps de la semaine,
  // le trait noir l'objectif. L'échelle s'adapte si l'objectif est dépassé.
  function renderGoals(rows) {
    if (rows.length === 0) {
      $('chart-goals').innerHTML = emptyChartHTML();
      return;
    }
    $('chart-goals').innerHTML = rows.map(function (r) {
      if (r.goal === 0) {
        return '<div class="goal-row">' + barRowHTML(label(r.subject), r.subject.color, 0, '—') +
          '<p class="goal-detail">Aucun objectif défini</p></div>';
      }
      const scale = Math.max(r.goal, r.weekMinutes);
      const done = percent(r.weekMinutes, r.goal);
      const reached = r.weekMinutes >= r.goal;

      return '<div class="goal-row">' +
        '<div class="bar-row">' +
          '<span class="bar-label" title="' + esc(r.subject.name) + '">' + esc(label(r.subject)) + '</span>' +
          '<div class="bar-track" aria-hidden="true">' +
            '<div class="bar-fill" style="width:' + percent(r.weekMinutes, scale) + '%;--subject-color:' + esc(r.subject.color) + '"></div>' +
            '<div class="goal-marker" style="left:calc(' + percent(r.goal, scale) + '% - 3px)"></div>' +
          '</div>' +
          '<span class="bar-value">' + done + ' %</span>' +
        '</div>' +
        '<p class="goal-detail' + (reached ? ' goal-detail--ok' : '') + '">' + Utils.formatMinutes(r.weekMinutes) + ' sur ' + Utils.formatMinutes(r.goal) +
          (reached ? ' — ✓ objectif atteint' : '') + '</p>' +
      '</div>';
    }).join('');
  }

  function renderAll() {
    const stats = aggregate();
    renderSummary(stats);
    renderWeek(stats);
    renderDonut(stats.rows, stats.totalMinutes);
    renderRings(stats.rows);
    renderDetail(stats.rows);
    renderGoals(stats.rows);
  }

  /* ======================================================================
     Formulaire des objectifs
     ====================================================================== */

  function renderGoalsForm() {
    const subjects = Store.getAll('subjects');
    const goals = Store.getSettings().weeklyGoals;

    $('goals-fields').innerHTML = subjects.map(function (subject) {
      const id = 'goal-' + esc(subject.id);
      return '<div class="field">' +
        '<label for="' + id + '"><span class="tag" style="--subject-color:' + esc(subject.color) + '">' + esc(label(subject)) + '</span></label>' +
        '<input type="number" id="' + id + '" data-subject="' + esc(subject.id) + '" min="0" max="' + MAX_GOAL_MINUTES +
          '" step="5" inputmode="numeric" placeholder="min / semaine" value="' + (goals[subject.id] > 0 ? goals[subject.id] : '') +
          '" aria-describedby="' + id + '-error">' +
        '<p class="field-error" id="' + id + '-error"></p>' +
      '</div>';
    }).join('');

    $('goals-submit').disabled = subjects.length === 0;
    goalsDirty = false;
  }

  function onGoalsSubmit(event) {
    event.preventDefault();
    Utils.clearErrors($('goals-form'));

    const newGoals = {};
    let firstInvalid = null;

    $('goals-fields').querySelectorAll('input').forEach(function (input) {
      const raw = input.value.trim();
      if (raw === '') return; // pas d'objectif pour cette matière

      const value = Number(raw);
      if (!Number.isInteger(value) || value < 0 || value > MAX_GOAL_MINUTES) {
        Utils.setFieldError(input, 'Entier entre 0 et ' + MAX_GOAL_MINUTES + ' minutes.');
        if (!firstInvalid) firstInvalid = input;
      } else if (value > 0) {
        newGoals[input.dataset.subject] = value;
      }
    });

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const settings = Store.getSettings();
    settings.weeklyGoals = newGoals;
    Store.saveSettings(settings);
    goalsDirty = false;
    $('goals-modal').close();
    Utils.showToast('Objectifs enregistrés.');
    renderAll();
  }

  /* ======================================================================
     Actualisation dynamique et initialisation
     ====================================================================== */

  // Recharge les statistiques quand les données ont pu changer ailleurs
  // (autre onglet, retour sur la page). Le formulaire n'est pas réécrit pendant une saisie.
  function refreshFromStorage() {
    renderAll();
    if (!goalsDirty) renderGoalsForm();
  }

  document.addEventListener('DOMContentLoaded', function () {
    Store.init();
    renderAll();
    renderGoalsForm();

    $('goals-form').addEventListener('submit', onGoalsSubmit);
    $('open-goals').addEventListener('click', function () {
      renderGoalsForm();
      Utils.clearErrors($('goals-form'));
      $('goals-modal').showModal();
    });
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { b.closest('dialog').close(); });
    });
    $('goals-fields').addEventListener('input', function () { goalsDirty = true; });

    window.addEventListener('storage', refreshFromStorage);
    window.addEventListener('pageshow', function (event) { if (event.persisted) refreshFromStorage(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshFromStorage(); });
  });
})();