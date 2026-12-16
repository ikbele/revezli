
const Store = (function () {
  'use strict';

  const PREFIX = 'studyplanner:';
  const COLLECTIONS = ['subjects', 'tasks', 'slots', 'sessions'];

  

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      console.error('Lecture LocalStorage impossible pour "' + key + '"', e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error('Écriture LocalStorage impossible pour "' + key + '"', e);
      return false;
    }
  }

 
  function init() {
    if (read('initialized', false)) return;
    resetDemo();
  }

  
  function resetDemo() {
    const demo = JSON.parse(JSON.stringify(DEMO_DATA)); 
    COLLECTIONS.forEach(function (name) { write(name, demo[name]); });
    write('settings', demo.settings);
    write('initialized', true);
  }

  
  function clearAll() {
    COLLECTIONS.concat(['settings']).forEach(function (name) { write(name, name === 'settings' ? getDefaultSettings() : []); });
    write('initialized', true);
  }

  function getDefaultSettings() {
    return {
      workMinutes: DEFAULT_SETTINGS.workMinutes,
      breakMinutes: DEFAULT_SETTINGS.breakMinutes,
      weeklyGoals: {}
    };
  }

  

  function generateId(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function getAll(collection) {
    return read(collection, []);
  }

  function saveAll(collection, items) {
    return write(collection, items);
  }

  function getById(collection, id) {
    return getAll(collection).find(function (item) { return item.id === id; }) || null;
  }

  
  function add(collection, item) {
    const items = getAll(collection);
    const created = Object.assign({ id: generateId(collection.slice(0, 3)) }, item);
    items.push(created);
    saveAll(collection, items);
    return created;
  }

  
  function update(collection, id, changes) {
    const items = getAll(collection);
    const index = items.findIndex(function (item) { return item.id === id; });
    if (index === -1) return null;
    items[index] = Object.assign({}, items[index], changes, { id: id });
    saveAll(collection, items);
    return items[index];
  }

  
  function remove(collection, id) {
    const items = getAll(collection);
    const filtered = items.filter(function (item) { return item.id !== id; });
    if (filtered.length === items.length) return false;
    saveAll(collection, filtered);
    return true;
  }

  
  function removeTask(taskId) {
    saveAll('slots', getAll('slots').filter(function (s) { return s.taskId !== taskId; }));
    saveAll('sessions', getAll('sessions').map(function (s) {
      return s.taskId === taskId ? Object.assign({}, s, { taskId: null }) : s;
    }));
    return remove('tasks', taskId);
  }

  
  function removeSubject(subjectId) {
    getAll('tasks')
      .filter(function (t) { return t.subjectId === subjectId; })
      .forEach(function (t) { removeTask(t.id); });
    saveAll('sessions', getAll('sessions').filter(function (s) { return s.subjectId !== subjectId; }));

    const settings = getSettings();
    delete settings.weeklyGoals[subjectId];
    saveSettings(settings);

    return remove('subjects', subjectId);
  }

  

  function getSettings() {
    const settings = read('settings', null) || getDefaultSettings();
    if (!settings.weeklyGoals) settings.weeklyGoals = {};
    return settings;
  }

  function saveSettings(settings) {
    return write('settings', settings);
  }

  

  return {
    init: init,
    resetDemo: resetDemo,
    clearAll: clearAll,
    generateId: generateId,
    getAll: getAll,
    saveAll: saveAll,
    getById: getById,
    add: add,
    update: update,
    remove: remove,
    removeTask: removeTask,
    removeSubject: removeSubject,
    getSettings: getSettings,
    saveSettings: saveSettings
  };
})();