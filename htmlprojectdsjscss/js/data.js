

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];


const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];


const PRIORITIES = ['haute', 'moyenne', 'basse'];
const STATUSES = ['a-faire', 'termine'];


const DEFAULT_SETTINGS = {
  workMinutes: 25,
  breakMinutes: 5
};


function demoDate(offset) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${j}`;
}


function demoTimestamp(daysAgo, hour) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}



const DEMO_DATA = {

  subjects: [
    { id: 'sub_algo',  name: 'Algorithmique',    color: '#9e99f3', coef: 3 },
    { id: 'sub_bdd',   name: 'Bases de données', color: '#62c5de', coef: 2 },
    { id: 'sub_res',   name: 'Réseaux',          color: '#eaaf6b', coef: 2 },
    { id: 'sub_ang',   name: 'Anglais',          color: '#d580a6', coef: 1 }
  ],

  // Tâches : matière, titre, description, priorité, échéance, durée estimée (min), statut
  tasks: [
    { id: 'task_1', subjectId: 'sub_algo', title: 'Réviser les tris et la complexité',
      description: 'Tri à bulles, fusion, rapide + notation O(n).',
      priority: 'haute', dueDate: demoDate(2), estimatedMinutes: 90, status: 'a-faire' },
    { id: 'task_2', subjectId: 'sub_algo', title: 'Exercices sur les arbres binaires',
      description: 'Série de TD n°4.',
      priority: 'moyenne', dueDate: demoDate(6), estimatedMinutes: 60, status: 'a-faire' },
    { id: 'task_3', subjectId: 'sub_bdd', title: 'Requêtes SQL avec jointures',
      description: 'INNER JOIN, LEFT JOIN, GROUP BY.',
      priority: 'haute', dueDate: demoDate(-1), estimatedMinutes: 75, status: 'a-faire' },
    { id: 'task_4', subjectId: 'sub_bdd', title: 'Normalisation (1FN, 2FN, 3FN)',
      description: 'Refaire les exemples du cours.',
      priority: 'moyenne', dueDate: demoDate(4), estimatedMinutes: 45, status: 'a-faire' },
    { id: 'task_5', subjectId: 'sub_res', title: 'Modèle OSI et TCP/IP',
      description: 'Fiche de synthèse des couches.',
      priority: 'basse', dueDate: demoDate(9), estimatedMinutes: 40, status: 'a-faire' },
    { id: 'task_6', subjectId: 'sub_res', title: 'Adressage IP et sous-réseaux',
      description: 'Calculs de masques et plages d\'adresses.',
      priority: 'haute', dueDate: demoDate(3), estimatedMinutes: 60, status: 'a-faire' },
    { id: 'task_7', subjectId: 'sub_ang', title: 'Préparer la présentation orale',
      description: 'Plan + 10 diapositives.',
      priority: 'moyenne', dueDate: demoDate(7), estimatedMinutes: 90, status: 'a-faire' },
    { id: 'task_8', subjectId: 'sub_algo', title: 'Récursivité : fiche de cours',
      description: 'Déjà relue.',
      priority: 'basse', dueDate: demoDate(-3), estimatedMinutes: 30, status: 'termine' }
  ],

 
  slots: [
    { id: 'slot_1', taskId: 'task_1', day: 0, hour: 9 },
    { id: 'slot_2', taskId: 'task_3', day: 1, hour: 14 },
    { id: 'slot_3', taskId: 'task_6', day: 2, hour: 10 },
    { id: 'slot_4', taskId: 'task_4', day: 3, hour: 16 },
    { id: 'slot_5', taskId: 'task_7', day: 4, hour: 11 }
  ],

  
  sessions: [
    { id: 'ses_1', subjectId: 'sub_algo', taskId: 'task_8', minutes: 25, endedAt: demoTimestamp(5, 10) },
    { id: 'ses_2', subjectId: 'sub_algo', taskId: 'task_1', minutes: 25, endedAt: demoTimestamp(3, 15) },
    { id: 'ses_3', subjectId: 'sub_bdd',  taskId: 'task_3', minutes: 25, endedAt: demoTimestamp(2, 11) },
    { id: 'ses_4', subjectId: 'sub_res',  taskId: 'task_6', minutes: 25, endedAt: demoTimestamp(1, 17) },
    { id: 'ses_5', subjectId: 'sub_ang',  taskId: 'task_7', minutes: 25, endedAt: demoTimestamp(1, 9) },
    { id: 'ses_6', subjectId: 'sub_algo', taskId: 'task_1', minutes: 25, endedAt: demoTimestamp(0, 8) }
  ],


  settings: {
    workMinutes: DEFAULT_SETTINGS.workMinutes,
    breakMinutes: DEFAULT_SETTINGS.breakMinutes,
    weeklyGoals: {
      sub_algo: 180,
      sub_bdd: 120,
      sub_res: 90,
      sub_ang: 60
    }
  }
};