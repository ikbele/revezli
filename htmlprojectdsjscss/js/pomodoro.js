

(function () {
  'use strict';

  const esc = Utils.escapeHTML;
  const $ = function (id) { return document.getElementById(id); };

  const TICK_MS = 250;        // fréquence de rafraîchissement de l'affichage
  const HISTORY_LIMIT = 10;   // nombre de sessions affichées dans l'historique
  const LIMITS = { work: { min: 1, max: 120 }, pause: { min: 1, max: 60 } };
  const BASE_TITLE = document.title;
  const RING_LENGTH = 779;    // circonférence du cercle (2π × 124)
  const DEFAULT_EMOJI = '📘';

  // État du minuteur : mode ('work' | 'pause'), temps restant, heure de fin prévue.
  const state = { mode: 'work', remainingMs: 0, endAt: 0, running: false, timerId: null };

  

  function getDurations() {
    const settings = Store.getSettings();
    return {
      work: settings.workMinutes || DEFAULT_SETTINGS.workMinutes,
      pause: settings.breakMinutes || DEFAULT_SETTINGS.breakMinutes
    };
  }

  function durationMs(mode) {
    return getDurations()[mode] * 60000;
  }

  function formatClock(ms) {
    const total = Math.ceil(ms / 1000);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  }

  /* ======================================================================
     Matière ou tâche associée
     ====================================================================== */

  // Liste groupée par matière : « Matière entière » + tâches non terminées de la matière.
  function populateLinks() {
    const select = $('timer-link');
    const previous = select.value;
    const pending = Store.getAll('tasks').filter(function (t) { return t.status !== 'termine'; });

    select.innerHTML = '<option value="">Choisir une matière ou une tâche</option>' +
      Store.getAll('subjects').map(function (subject) {
        const tasks = pending.filter(function (t) { return t.subjectId === subject.id; });
        return '<optgroup label="' + esc((subject.emoji || DEFAULT_EMOJI) + ' ' + subject.name) + '">' +
          '<option value="subject:' + esc(subject.id) + '">Matière entière : ' + esc(subject.name) + '</option>' +
          tasks.map(function (t) { return '<option value="task:' + esc(t.id) + '">' + esc(t.title) + '</option>'; }).join('') +
          '</optgroup>';
      }).join('');

    if (Array.prototype.some.call(select.options, function (o) { return o.value === previous; })) select.value = previous;
  }

  // Retourne { subjectId, taskId } selon la sélection, ou null si invalide.
  function parseLink() {
    const parts = $('timer-link').value.split(':');
    if (parts.length !== 2) return null;

    if (parts[0] === 'task') {
      const task = Store.getById('tasks', parts[1]);
      return task ? { subjectId: task.subjectId, taskId: task.id } : null;
    }
    if (parts[0] === 'subject') {
      return Store.getById('subjects', parts[1]) ? { subjectId: parts[1], taskId: null } : null;
    }
    return null;
  }

  // Texte sous le chronomètre : « Concentré sur : 💻 Algorithmique — Réviser les tris ».
  function linkLabel() {
    const link = parseLink();
    if (!link) return 'Choisissez une matière ou une tâche pour commencer.';
    const subject = Store.getById('subjects', link.subjectId);
    const task = link.taskId ? Store.getById('tasks', link.taskId) : null;
    return 'Concentré sur : ' + (subject ? (subject.emoji || DEFAULT_EMOJI) + ' ' + subject.name : '') + (task ? ' — ' + task.title : '');
  }

  /* ======================================================================
     Affichage du minuteur
     ====================================================================== */

  function render() {
    const total = durationMs(state.mode);
    const percent = total > 0 ? Math.min(100, Math.round(((total - state.remainingMs) / total) * 100)) : 0;
    const clock = formatClock(state.remainingMs);

    $('timer-display').textContent = clock;
    $('timer-mode').textContent = state.mode === 'work' ? 'Travail' : 'Pause';
    $('timer-card').classList.toggle('timer-card--break', state.mode === 'pause');
    $('timer-ring-bar').style.strokeDashoffset = RING_LENGTH * (1 - (total > 0 ? (total - state.remainingMs) / total : 0));
    $('timer-sub').textContent = state.mode === 'work' ? linkLabel() : 'Prenez le temps de souffler, vous l\'avez mérité 🌿';
    $('timer-progress').setAttribute('aria-valuenow', String(percent));

    // Boutons : Démarrer devient « Reprendre » après une pause en cours de session.
    $('btn-start').disabled = state.running;
    $('btn-start').textContent = state.remainingMs < total ? '▶ Reprendre' : '▶ Démarrer';
    $('btn-pause').disabled = !state.running;

    // Réglages et sélection verrouillés pendant le décompte.
    $('timer-link').disabled = state.running;
    $('setting-work').disabled = state.running;
    $('setting-pause').disabled = state.running;
    $('settings-submit').disabled = state.running;
    $('open-settings').disabled = state.running;

    // En mode focus, la liste de choix n'est masquée que lorsqu'une matière ou tâche est déjà choisie.
    document.body.classList.toggle('has-link', !!parseLink());

    document.title = state.running ? clock + ' — ' + BASE_TITLE : BASE_TITLE;
  }

  function showAlert(message, type) {
    const alert = $('timer-alert');
    alert.className = 'alert alert--' + type;
    alert.textContent = message;
    alert.hidden = false;
  }

  function hideAlert() {
    $('timer-alert').hidden = true;
  }

  // Signal sonore bref (facultatif : ignoré si le navigateur le refuse).
  function beep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.frequency.value = 880;
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.8);
    } catch (e) { /* son indisponible : sans conséquence */ }
  }

  /* ======================================================================
     Commandes : démarrer, pause, réinitialiser
     ====================================================================== */

  function setMode(mode) {
    state.mode = mode;
    state.remainingMs = durationMs(mode);
    render();
  }

  function stopTimer() {
    clearInterval(state.timerId);
    state.timerId = null;
    state.running = false;
  }

  function start() {
    if (state.running) return;

    // Une session de travail doit être rattachée à une matière ou une tâche.
    if (state.mode === 'work' && !parseLink()) {
      Utils.setFieldError($('timer-link'), 'Choisissez une matière ou une tâche avant de démarrer.');
      $('timer-link').focus();
      return;
    }
    Utils.setFieldError($('timer-link'), '');
    hideAlert();

    state.endAt = Date.now() + state.remainingMs;
    state.running = true;
    state.timerId = setInterval(tick, TICK_MS);
    render();
  }

  function pause() {
    if (!state.running) return;
    state.remainingMs = Math.max(0, state.endAt - Date.now());
    stopTimer();
    render();
  }

  function reset() {
    stopTimer();
    hideAlert();
    setMode('work');
  }

  function tick() {
    state.remainingMs = Math.max(0, state.endAt - Date.now());
    if (state.remainingMs <= 0) {
      complete();
    } else {
      render();
    }
  }

  // Fin d'une période : enregistrement (travail uniquement), avertissement, passage au mode suivant.
  function complete() {
    stopTimer();

    if (state.mode === 'work') {
      const link = parseLink();
      if (link) {
        Store.add('sessions', {
          subjectId: link.subjectId,
          taskId: link.taskId,
          minutes: getDurations().work,
          endedAt: new Date().toISOString()
        });
      }
      showAlert('Session terminée ! Prenez une pause de ' + getDurations().pause + ' min.', 'ok');
      Utils.showToast('Session de travail terminée et enregistrée.');
      setMode('pause');
      renderHistory();
    } else {
      showAlert('Pause terminée. Prêt pour une nouvelle session ?', 'info');
      Utils.showToast('Pause terminée.', 'info');
      setMode('work');
    }
    beep();
    if (navigator.vibrate) navigator.vibrate(300);
  }

  /* ======================================================================
     Mode focus : minuteur en plein écran, sans en-tête ni menus
     ====================================================================== */

  function setFocus(on) {
    document.body.classList.toggle('is-focus', on);
    $('exit-focus').hidden = !on;
    if (on) {
      // Plein écran réel si le navigateur l'autorise ; sinon la mise en page focus suffit.
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(function () { /* refusé : sans conséquence */ });
      }
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () { /* déjà quitté */ });
    }
  }

  /* ======================================================================
     Réglages des durées
     ====================================================================== */

  function fillSettingsForm() {
    const durations = getDurations();
    $('setting-work').value = durations.work;
    $('setting-pause').value = durations.pause;
  }

  function readMinutes(input, limits, label) {
    const raw = input.value.trim();
    const value = Number(raw);
    if (raw === '' || !Number.isInteger(value) || value < limits.min || value > limits.max) {
      Utils.setFieldError(input, label + ' : entier entre ' + limits.min + ' et ' + limits.max + ' minutes.');
      return null;
    }
    return value;
  }

  function onSettingsSubmit(event) {
    event.preventDefault();
    Utils.clearErrors($('settings-form'));

    const work = readMinutes($('setting-work'), LIMITS.work, 'Durée de travail');
    const pauseMin = readMinutes($('setting-pause'), LIMITS.pause, 'Durée de pause');
    if (work === null || pauseMin === null) {
      (work === null ? $('setting-work') : $('setting-pause')).focus();
      return;
    }

    Store.saveSettings(Object.assign({}, Store.getSettings(), { workMinutes: work, breakMinutes: pauseMin }));
    setMode(state.mode); // repart de la nouvelle durée complète
    hideAlert();
    $('settings-modal').close();
    Utils.showToast('Durées enregistrées.');
  }

  /* ======================================================================
     Historique et résumé
     ====================================================================== */

  function formatDateTime(iso) {
    return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function renderHistory() {
    const subjects = {};
    const tasks = {};
    Store.getAll('subjects').forEach(function (s) { subjects[s.id] = s; });
    Store.getAll('tasks').forEach(function (t) { tasks[t.id] = t; });

    const sessions = Store.getAll('sessions').slice().sort(function (a, b) {
      return b.endedAt.localeCompare(a.endedAt);
    });

    // Tableau des dernières sessions.
    const shown = sessions.slice(0, HISTORY_LIMIT);
    const totalMinutes = sessions.reduce(function (acc, s) { return acc + s.minutes; }, 0);
    $('history-count').textContent = sessions.length === 0
      ? ''
      : shown.length + (shown.length > 1 ? ' dernières sessions' : ' dernière session') + ' sur ' + sessions.length +
        ' · Total : ' + Utils.formatMinutes(totalMinutes);
    $('clear-history').disabled = sessions.length === 0;

    if (shown.length === 0) {
      $('history-body').innerHTML = '<tr><td colspan="4" class="muted text-center">Aucune session terminée pour le moment. Lancez votre première session 🌸</td></tr>';
      return;
    }
    $('history-body').innerHTML = shown.map(function (session) {
      const subject = subjects[session.subjectId];
      const task = session.taskId ? tasks[session.taskId] : null;
      return '<tr>' +
        '<td>' + formatDateTime(session.endedAt) + '</td>' +
        '<td><span class="tag" style="--subject-color:' + esc(subject ? subject.color : '#a78a98') + '">' +
          esc(subject ? (subject.emoji || DEFAULT_EMOJI) + ' ' + subject.name : 'Matière supprimée') + '</span></td>' +
        '<td>' + (task ? esc(task.title) : '—') + '</td>' +
        '<td class="duration">' + Utils.formatMinutes(session.minutes) + '</td>' +
      '</tr>';
    }).join('');
  }

  function onClearHistory() {
    Utils.confirmAction("Supprimer toutes les sessions de l'historique ?", 'Effacer').then(function (confirmed) {
      if (!confirmed) return;
      Store.saveAll('sessions', []);
      Utils.showToast('Historique effacé.', 'info');
      renderHistory();
    });
  }

  /* ======================================================================
     Initialisation
     ====================================================================== */

  document.addEventListener('DOMContentLoaded', function () {
    Store.init();
    populateLinks();
    fillSettingsForm();
    setMode('work');
    renderHistory();

    $('btn-start').addEventListener('click', start);
    $('btn-pause').addEventListener('click', pause);
    $('btn-reset').addEventListener('click', reset);
    $('settings-form').addEventListener('submit', onSettingsSubmit);
    $('clear-history').addEventListener('click', onClearHistory);
    $('open-focus').addEventListener('click', function () { setFocus(true); });
    $('exit-focus').addEventListener('click', function () { setFocus(false); });
    // Échap (ou sortie du plein écran par le navigateur) quitte aussi le mode focus.
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement) setFocus(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && document.body.classList.contains('is-focus')) setFocus(false);
    });
    $('open-history').addEventListener('click', function () {
      renderHistory();
      $('history-modal').showModal();
    });
    $('open-settings').addEventListener('click', function () {
      Utils.clearErrors($('settings-form'));
      fillSettingsForm();
      $('settings-modal').showModal();
    });
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { b.closest('dialog').close(); });
    });
    $('timer-link').addEventListener('change', function () { Utils.setFieldError($('timer-link'), ''); render(); });

    // Avertit avant de quitter la page si un minuteur est en cours.
    window.addEventListener('beforeunload', function (event) {
      if (state.running) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
  });
})();