/* Слой бизнес-логики: состояние, операции над сущностями, расчёт метрик потока. */
const Store = (() => {
  const DAY = 86400000;
  const subs = [];
  let state = null;

  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const now = () => Date.now();

  function seed() {
    const t = now();
    const users = [
      { id: 'u1', name: 'Иван Петров', role: 'manager' },
      { id: 'u2', name: 'Алексей Смирнов', role: 'member' },
      { id: 'u3', name: 'Мария Петрова', role: 'member' },
      { id: 'u4', name: 'Елена Кузнецова', role: 'member' }
    ];
    const labels = [
      { id: 'l1', name: 'Backend', color: '#2563eb' },
      { id: 'l2', name: 'Frontend', color: '#7c3aed' },
      { id: 'l3', name: 'Design', color: '#db2777' },
      { id: 'l4', name: 'Bug', color: '#dc2626' },
      { id: 'l5', name: 'Docs', color: '#059669' }
    ];
    const cols = [
      { id: 'c1', title: 'Бэклог', wip: 0, isDone: false },
      { id: 'c2', title: 'В работе', wip: 3, isDone: false },
      { id: 'c3', title: 'Ревью', wip: 2, isDone: false },
      { id: 'c4', title: 'Готово', wip: 0, isDone: true }
    ];
    const mk = (title, col, as, pr, pts, labelIds, daysAgo, due, extra = {}) => ({
      id: uid('t'), projectId: 'p1', columnId: col, title, description: extra.description || '',
      assigneeId: as, priority: pr, points: pts, labelIds, order: 0,
      due: due === null ? null : t + due * DAY, createdAt: t - daysAgo * DAY,
      startedAt: extra.startedAgo ? t - extra.startedAgo * DAY : null,
      doneAt: extra.doneAgo !== undefined ? t - extra.doneAgo * DAY : null,
      comments: extra.comments || []
    });
    const tasks = [
      mk('Описать требования к модулю отчётности', 'c1', null, 'low', 3, ['l5'], 6, 14),
      mk('Спроектировать схему уведомлений', 'c1', 'u3', 'medium', 5, ['l1'], 5, 10),
      mk('Форма регистрации пользователя', 'c1', 'u4', 'medium', 3, ['l2'], 4, 9),
      mk('Реализовать авторизацию через токены', 'c2', 'u2', 'high', 8, ['l1'], 7, 2, {
        startedAgo: 3, description: 'Выдача и проверка токенов доступа, обработка истечения срока действия.',
        comments: [{ id: 'm1', authorId: 'u1', text: 'Нужно учесть сценарий повторного входа.', at: t - 2 * DAY }]
      }),
      mk('Адаптивная вёрстка Kanban-доски', 'c2', 'u4', 'medium', 5, ['l2', 'l3'], 6, 3, { startedAgo: 2 }),
      mk('Исправить сброс фильтров при смене проекта', 'c2', 'u3', 'high', 2, ['l4', 'l2'], 2, -1, { startedAgo: 1 }),
      mk('Ревью модуля комментариев', 'c3', 'u2', 'medium', 3, ['l1'], 8, 1, { startedAgo: 5 }),
      mk('Обновить макеты страницы задачи', 'c3', 'u4', 'low', 2, ['l3'], 7, 4, { startedAgo: 4 }),
      mk('Настроить структуру проекта', 'c4', 'u2', 'medium', 2, ['l1'], 14, null, { startedAgo: 12, doneAgo: 10 }),
      mk('Подготовить дизайн-систему', 'c4', 'u4', 'medium', 5, ['l3'], 13, null, { startedAgo: 11, doneAgo: 6 }),
      mk('Описание API для задач', 'c4', 'u3', 'low', 3, ['l5', 'l1'], 10, null, { startedAgo: 8, doneAgo: 3 }),
      mk('Реализовать перетаскивание карточек', 'c4', 'u2', 'high', 8, ['l2'], 9, null, { startedAgo: 7, doneAgo: 1 })
    ];
    tasks.forEach((x, i) => { x.order = i; });
    return {
      users, labels, currentUserId: 'u1', activeProjectId: 'p1',
      projects: [
        { id: 'p1', name: 'Веб-платформа', description: 'Корпоративный портал: ядро, интерфейс, API', columns: cols },
        { id: 'p2', name: 'Мобильный клиент', description: 'Клиентское приложение для заказчиков',
          columns: [
            { id: 'c5', title: 'Идеи', wip: 0, isDone: false },
            { id: 'c6', title: 'В работе', wip: 2, isDone: false },
            { id: 'c7', title: 'Готово', wip: 0, isDone: true }
          ] }
      ],
      tasks
    };
  }

  function commit() {
    Storage.save(state);
    subs.forEach(fn => fn(state));
  }

  const project = id => state.projects.find(p => p.id === id);
  const activeProject = () => project(state.activeProjectId);
  const task = id => state.tasks.find(x => x.id === id);
  const user = id => state.users.find(u => u.id === id);
  const columnTasks = colId => state.tasks.filter(x => x.columnId === colId).sort((a, b) => a.order - b.order);
  const renumber = colId => columnTasks(colId).forEach((x, i) => { x.order = i; });

  function createProject(name, description = '') {
    const p = {
      id: uid('p'), name, description,
      columns: [
        { id: uid('c'), title: 'К выполнению', wip: 0, isDone: false },
        { id: uid('c'), title: 'В работе', wip: 3, isDone: false },
        { id: uid('c'), title: 'Готово', wip: 0, isDone: true }
      ]
    };
    state.projects.push(p);
    state.activeProjectId = p.id;
    commit();
  }

  function deleteProject(id) {
    state.tasks = state.tasks.filter(x => x.projectId !== id);
    state.projects = state.projects.filter(p => p.id !== id);
    if (state.activeProjectId === id) state.activeProjectId = state.projects[0] ? state.projects[0].id : null;
    commit();
  }

  function addColumn(title) {
    const p = activeProject();
    const done = p.columns.findIndex(c => c.isDone);
    const col = { id: uid('c'), title, wip: 0, isDone: false };
    p.columns.splice(done === -1 ? p.columns.length : done, 0, col);
    commit();
  }

  function updateColumn(colId, patch) {
    Object.assign(activeProject().columns.find(c => c.id === colId), patch);
    commit();
  }

  function deleteColumn(colId) {
    const p = activeProject();
    state.tasks = state.tasks.filter(x => x.columnId !== colId);
    p.columns = p.columns.filter(c => c.id !== colId);
    commit();
  }

  function applyColumnEffects(x) {
    const p = project(x.projectId);
    const col = p.columns.find(c => c.id === x.columnId);
    if (x.columnId !== p.columns[0].id && !x.startedAt) x.startedAt = now();
    x.doneAt = col.isDone ? (x.doneAt || now()) : null;
  }

  function saveTask(data) {
    let x = data.id ? task(data.id) : null;
    const isNew = !x;
    if (isNew) {
      x = { id: uid('t'), projectId: state.activeProjectId, createdAt: now(), startedAt: null, doneAt: null, comments: [], order: 1e9 };
      state.tasks.push(x);
    }
    const prevCol = x.columnId;
    const { columnId, id: _ignored, ...rest } = data;
    Object.assign(x, rest);
    if (isNew || columnId !== prevCol) {
      x.columnId = columnId;
      x.order = 1e9;
      applyColumnEffects(x);
      if (prevCol) renumber(prevCol);
    }
    renumber(x.columnId);
    commit();
    return x;
  }

  function moveTask(taskId, toColId, beforeId) {
    const x = task(taskId);
    const from = x.columnId;
    const list = columnTasks(toColId).filter(t => t.id !== taskId);
    const idx = beforeId ? list.findIndex(t => t.id === beforeId) : -1;
    list.splice(idx === -1 ? list.length : idx, 0, x);
    x.columnId = toColId;
    list.forEach((t, i) => { t.order = i; });
    if (from !== toColId) { applyColumnEffects(x); renumber(from); }
    commit();
  }

  function deleteTask(id) {
    state.tasks = state.tasks.filter(x => x.id !== id);
    commit();
  }

  function addComment(taskId, text) {
    task(taskId).comments.push({ id: uid('m'), authorId: state.currentUserId, text, at: now() });
    commit();
  }

  function metrics(projectId) {
    const p = project(projectId);
    const list = state.tasks.filter(x => x.projectId === projectId);
    const done = list.filter(x => x.doneAt);
    const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    const lead = done.map(x => (x.doneAt - x.createdAt) / DAY);
    const cycle = done.filter(x => x.startedAt).map(x => (x.doneAt - x.startedAt) / DAY);
    const t = now();
    const weekly = [3, 2, 1, 0].map(w => done.filter(x => x.doneAt > t - (w + 1) * 7 * DAY && x.doneAt <= t - w * 7 * DAY).length);
    return {
      total: list.length, done: done.length,
      points: list.reduce((s, x) => s + (x.points || 0), 0),
      pointsDone: done.reduce((s, x) => s + (x.points || 0), 0),
      leadTime: avg(lead), cycleTime: avg(cycle), weekly,
      perColumn: p.columns.map(c => ({ title: c.title, n: columnTasks(c.id).length, wip: c.wip })),
      violations: p.columns.filter(c => c.wip && columnTasks(c.id).length > c.wip).length,
      load: state.users.map(u => ({ name: u.name, n: list.filter(x => x.assigneeId === u.id && !x.doneAt).length })),
      overdue: list.filter(x => !x.doneAt && x.due && x.due < t).length
    };
  }

  return {
    init() {
      state = Storage.load() || seed();
      if (!activeProject() && state.projects[0]) state.activeProjectId = state.projects[0].id;
    },
    subscribe(fn) { subs.push(fn); },
    get state() { return state; },
    reset() { Storage.clear(); state = seed(); commit(); },
    replace(obj) {
      if (!obj || !Array.isArray(obj.projects) || !Array.isArray(obj.tasks) || !Array.isArray(obj.users)) {
        throw new Error('Неверный формат файла');
      }
      state = obj; commit();
    },
    setActiveProject(id) { state.activeProjectId = id; commit(); },
    setCurrentUser(id) { state.currentUserId = id; commit(); },
    activeProject, project, task, user, columnTasks, metrics,
    createProject, deleteProject, addColumn, updateColumn, deleteColumn,
    saveTask, moveTask, deleteTask, addComment
  };
})();
