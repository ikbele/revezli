

const Utils = (function () {
  'use strict';

 
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

 
  function toISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function todayISO() {
    return toISO(new Date());
  }

  function parseISO(iso) {
    const parts = iso.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function formatDate(iso) {
    return parseISO(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

 
  function daysUntil(iso) {
    return Math.round((parseISO(iso) - parseISO(todayISO())) / 86400000);
  }

 
  function todayIndex() {
    return (new Date().getDay() + 6) % 7;
  }


  function formatMinutes(minutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return m + ' min';
    return m === 0 ? h + ' h' : h + ' h ' + String(m).padStart(2, '0');
  }

  
  function deadlineState(dueDate, status) {
    if (status === 'termine') return 'done';
    const days = daysUntil(dueDate);
    if (days < 0) return 'late';
    return days <= 3 ? 'soon' : 'ok';
  }

  
  function dueText(iso) {
    const days = daysUntil(iso);
    if (days < 0) return 'en retard de ' + (-days) + (days < -1 ? ' jours' : ' jour');
    if (days === 0) return "aujourd'hui";
    if (days === 1) return 'demain';
    return 'dans ' + days + ' jours';
  }

 
  function setFieldError(input, message) {
    const error = document.getElementById(input.id + '-error');
    if (message) {
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
      if (error) { error.textContent = message; error.classList.add('is-visible'); }
    } else {
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      if (error) { error.textContent = ''; error.classList.remove('is-visible'); }
    }
  }

  function clearErrors(form) {
    form.querySelectorAll('input, select, textarea').forEach(function (field) {
      if (field.id) setFieldError(field, '');
    });
  }

 
  function showToast(message, type) {
    let region = document.getElementById('toast-region');
    if (!region) {
      region = document.createElement('div');
      region.id = 'toast-region';
      region.className = 'toast-region';
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    const toast = document.createElement('div');
    toast.className = 'toast' + (type && type !== 'success' ? ' toast--' + type : '');
    toast.textContent = message;
    region.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 3500);
  }

  
    
  function confirmAction(message, confirmLabel) {
    return new Promise(function (resolve) {
      if (typeof HTMLDialogElement === 'undefined') {
        resolve(window.confirm(message)); // solution de secours
        return;
      }
      const dialog = document.createElement('dialog');
      dialog.className = 'dialog';
      dialog.setAttribute('aria-labelledby', 'dialog-title');
      dialog.innerHTML =
        '<form method="dialog">' +
        '<h2 id="dialog-title">Confirmation</h2>' +
        '<p class="dialog-message"></p>' +
        '<div class="dialog-actions">' +
        '<button type="submit" value="cancel" class="btn btn--ghost">Annuler</button>' +
        '<button type="submit" value="ok" class="btn btn--danger"></button>' +
        '</div></form>';
      dialog.querySelector('.dialog-message').textContent = message;
      dialog.querySelector('[value="ok"]').textContent = confirmLabel || 'Supprimer';
      dialog.addEventListener('close', function () {
        resolve(dialog.returnValue === 'ok');
        dialog.remove();
      });
      document.body.appendChild(dialog);
      dialog.showModal();
    });
  }


  function initNav() {
    const nav = document.querySelector('.site-nav');
    const toggle = document.querySelector('.nav-toggle');
    if (!nav) return;

  
    const current = window.location.pathname.split('/').pop() || 'index.html';
    nav.querySelectorAll('a').forEach(function (link) {
      if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'page');
    });

    // Menu mobile.
    if (toggle) {
      toggle.addEventListener('click', function () {
        const open = nav.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', String(open));
      });
    }
  }

  
  document.addEventListener('DOMContentLoaded', function () {
    if (typeof Store !== 'undefined') Store.init();
    initNav();
  });

  return {
    escapeHTML: escapeHTML,
    toISO: toISO,
    todayISO: todayISO,
    parseISO: parseISO,
    formatDate: formatDate,
    daysUntil: daysUntil,
    todayIndex: todayIndex,
    formatMinutes: formatMinutes,
    deadlineState: deadlineState,
    dueText: dueText,
    setFieldError: setFieldError,
    clearErrors: clearErrors,
    showToast: showToast,
    confirmAction: confirmAction
  };
})();