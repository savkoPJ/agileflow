/* Слой представления: отрисовка досок, метрик и диалога задачи, обработка Drag & Drop. */
const UI = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = n => n.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const fmtDate = ts => new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  const PRIORITY = { high: 'Высокий', medium: 'Средний', low: 'Низкий' };
  const filters = { q: '', assignee: '', priority: '' };
  let view = 'board';
  let dragId = null;

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function visible(t) {
    const q = filters.q.trim().toLowerCase();
    if (q && !(t.title + ' ' + t.description).toLowerCase().includes(q)) return false;
    if (filters.assignee && t.assigneeId !== filters.assignee) return false;
    if (filters.priority && t.priority !== filters.priority) return false;
    return true;
  }

  function renderChrome() {
    const s = Store.state;
    $('#project-list').innerHTML = s.projects.map(p =>
      `<li><button class="proj ${p.id === s.activeProjectId ? 'active' : ''}" data-proj="${p.id}">${esc(p.name)}</button>
       <button class="mini" data-del-proj="${p.id}" title="Удалить проект">✕</button></li>`).join('');
    const opts = s.users.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('');
    $('#current-user').innerHTML = opts;
    $('#current-user').value = s.currentUserId;
    $('#filter-assignee').innerHTML = '<option value="">Все исполнители</option>' + opts;
    $('#filter-assignee').value = filters.assignee;
    document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  }

  function cardHtml(t) {
    const s = Store.state;
    const u = Store.user(t.assigneeId);
    const labels = (t.labelIds || []).map(id => s.labels.find(l => l.id === id)).filter(Boolean)
      .map(l => `<span class="chip" style="--c:${l.color}">${esc(l.name)}</span>`).join('');
    const overdue = t.due && !t.doneAt && t.due < Date.now();
    return `<article class="card" draggable="true" data-task="${t.id}">
      <div class="chips">${labels}</div>
      <div class="card-title">${esc(t.title)}</div>
      <div class="card-foot">
        <span class="prio ${t.priority}" title="Приоритет: ${PRIORITY[t.priority]}"></span>
        ${t.due ? `<span class="due ${overdue ? 'late' : ''}">${fmtDate(t.due)}</span>` : ''}
        ${t.points ? `<span class="pts">${t.points} SP</span>` : ''}
        ${t.comments.length ? `<span class="cm">💬 ${t.comments.length}</span>` : ''}
        <span class="avatar" title="${u ? esc(u.name) : 'Не назначен'}">${u ? initials(u.name) : '?'}</span>
      </div></article>`;
  }

  function renderBoard() {
    const p = Store.activeProject();
    if (!p) { $('#main').innerHTML = '<div class="empty">Создайте первый проект, чтобы начать работу.</div>'; return; }
    const cols = p.columns.map(c => {
      const all = Store.columnTasks(c.id);
      const over = c.wip && all.length > c.wip;
      return `<section class="column ${over ? 'over' : ''}" data-col="${c.id}">
        <header class="col-head">
          <span class="col-title">${esc(c.title)}</span>
          <span class="badge ${over ? 'over' : ''}" title="Лимит WIP">${all.length}${c.wip ? ' / ' + c.wip : ''}</span>
          <span class="col-tools">
            <button class="mini" data-act="rename-col" data-col="${c.id}" title="Переименовать">✎</button>
            <button class="mini" data-act="wip-col" data-col="${c.id}" title="Лимит WIP">⏱</button>
            <button class="mini" data-act="del-col" data-col="${c.id}" title="Удалить колонку">✕</button>
          </span>
        </header>
        <div class="cards" data-col="${c.id}">${all.filter(visible).map(cardHtml).join('')}</div>
        <button class="add-task" data-act="add-task" data-col="${c.id}">+ Добавить задачу</button>
      </section>`;
    }).join('');
    $('#main').innerHTML = `<div class="board-head"><div><h1>${esc(p.name)}</h1><p>${esc(p.description)}</p></div>
      <button class="primary" data-act="add-col">+ Колонка</button></div><div class="board">${cols}</div>`;
  }

  function renderMetrics() {
    const p = Store.activeProject();
    if (!p) { $('#main').innerHTML = ''; return; }
    const m = Store.metrics(p.id);
    const max = Math.max(1, ...m.perColumn.map(c => c.n));
    const maxW = Math.max(1, ...m.weekly);
    const maxL = Math.max(1, ...m.load.map(l => l.n));
    const kpi = (v, l, cls = '') => `<div class="kpi ${cls}"><b>${v}</b><span>${l}</span></div>`;
    $('#main').innerHTML = `<div class="board-head"><div><h1>Метрики потока: ${esc(p.name)}</h1>
      <p>Показатели рассчитываются по временным меткам задач</p></div></div>
      <div class="kpis">
        ${kpi(m.total, 'задач в проекте')}${kpi(m.done, 'завершено')}
        ${kpi(m.leadTime.toFixed(1) + ' дн.', 'средний Lead Time')}${kpi(m.cycleTime.toFixed(1) + ' дн.', 'средний Cycle Time')}
        ${kpi(m.pointsDone + ' / ' + m.points, 'story points', '')}${kpi(m.violations, 'нарушений WIP', m.violations ? 'bad' : '')}
        ${kpi(m.overdue, 'просрочено', m.overdue ? 'bad' : '')}
      </div>
      <div class="panels">
        <div class="panel"><h3>Распределение по колонкам</h3>${m.perColumn.map(c =>
          `<div class="bar-row"><span>${esc(c.title)}</span><div class="bar"><i style="width:${c.n / max * 100}%"></i></div><em>${c.n}</em></div>`).join('')}</div>
        <div class="panel"><h3>Пропускная способность (задач за неделю)</h3>${m.weekly.map((n, i) =>
          `<div class="bar-row"><span>${i === 3 ? 'Эта неделя' : (3 - i) + ' нед. назад'}</span><div class="bar"><i class="g" style="width:${n / maxW * 100}%"></i></div><em>${n}</em></div>`).join('')}</div>
        <div class="panel"><h3>Загрузка участников (открытые задачи)</h3>${m.load.map(l =>
          `<div class="bar-row"><span>${esc(l.name)}</span><div class="bar"><i class="o" style="width:${l.n / maxL * 100}%"></i></div><em>${l.n}</em></div>`).join('')}</div>
      </div>`;
  }

  function render() {
    renderChrome();
    if (view === 'metrics') renderMetrics(); else renderBoard();
  }

  function openTask(id, colId) {
    const s = Store.state;
    const p = Store.activeProject();
    const t = id ? Store.task(id) : { title: '', description: '', columnId: colId || p.columns[0].id, assigneeId: '', priority: 'medium', points: 0, due: null, labelIds: [], comments: [] };
    const dlg = $('#task-dialog');
    const dueVal = t.due ? new Date(t.due).toISOString().slice(0, 10) : '';
    dlg.innerHTML = `<form method="dialog" id="task-form" class="task-form">
      <h2>${id ? 'Редактирование задачи' : 'Новая задача'}</h2>
      <label>Заголовок<input name="title" required maxlength="120" value="${esc(t.title)}"></label>
      <label>Описание<textarea name="description" rows="3">${esc(t.description)}</textarea></label>
      <div class="row3">
        <label>Колонка<select name="columnId">${p.columns.map(c => `<option value="${c.id}" ${c.id === t.columnId ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label>
        <label>Исполнитель<select name="assigneeId"><option value="">Не назначен</option>${s.users.map(u => `<option value="${u.id}" ${u.id === t.assigneeId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
        <label>Приоритет<select name="priority">${Object.entries(PRIORITY).map(([k, v]) => `<option value="${k}" ${k === t.priority ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>
      <div class="row3">
        <label>Срок<input type="date" name="due" value="${dueVal}"></label>
        <label>Оценка (SP)<input type="number" name="points" min="0" max="100" value="${t.points || 0}"></label>
        <div class="labels-box"><span>Метки</span>${s.labels.map(l => `<label class="lbl"><input type="checkbox" name="label" value="${l.id}" ${(t.labelIds || []).includes(l.id) ? 'checked' : ''}><span class="chip" style="--c:${l.color}">${esc(l.name)}</span></label>`).join('')}</div>
      </div>
      ${id ? `<div class="comments"><h3>Комментарии (${t.comments.length})</h3>
        ${t.comments.map(c => { const a = Store.user(c.authorId); return `<div class="comment"><b>${a ? esc(a.name) : '—'}</b> <small>${fmtDate(c.at)}</small><p>${esc(c.text)}</p></div>`; }).join('')}
        <div class="comment-add"><input id="comment-text" placeholder="Добавить комментарий…"><button type="button" id="comment-send">Отправить</button></div></div>` : ''}
      <div class="dlg-actions">
        ${id ? '<button type="button" class="danger" id="task-delete">Удалить</button>' : ''}
        <span class="spacer"></span>
        <button type="button" id="task-cancel">Отмена</button>
        <button type="submit" class="primary">Сохранить</button>
      </div></form>`;
    dlg.showModal();
    $('#task-cancel', dlg).onclick = () => dlg.close();
    const del = $('#task-delete', dlg);
    if (del) del.onclick = () => { if (confirm('Удалить задачу?')) { Store.deleteTask(id); dlg.close(); toast('Задача удалена'); } };
    const send = $('#comment-send', dlg);
    if (send) send.onclick = () => {
      const v = $('#comment-text', dlg).value.trim();
      if (!v) return;
      Store.addComment(id, v); openTask(id);
    };
    $('#task-form', dlg).onsubmit = e => {
      const f = new FormData(e.target);
      const title = String(f.get('title')).trim();
      if (!title) { e.preventDefault(); return; }
      Store.saveTask({
        id: id || null, title, description: String(f.get('description')).trim(),
        columnId: f.get('columnId'), assigneeId: f.get('assigneeId') || null, priority: f.get('priority'),
        points: Number(f.get('points')) || 0, due: f.get('due') ? new Date(f.get('due')).getTime() : null,
        labelIds: f.getAll('label')
      });
      toast('Задача сохранена');
    };
  }

  function dropTarget(container, y) {
    const cards = [...container.querySelectorAll('.card:not(.dragging)')];
    const next = cards.find(c => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return next ? next.dataset.task : null;
  }

  function bindBoard() {
    const main = $('#main');
    main.addEventListener('click', e => {
      const act = e.target.closest('[data-act]');
      const card = e.target.closest('.card');
      const p = Store.activeProject();
      if (act) {
        const col = act.dataset.col;
        const c = p && p.columns.find(x => x.id === col);
        switch (act.dataset.act) {
          case 'add-task': openTask(null, col); break;
          case 'add-col': { const n = prompt('Название колонки:'); if (n && n.trim()) Store.addColumn(n.trim()); break; }
          case 'rename-col': { const n = prompt('Новое название:', c.title); if (n && n.trim()) Store.updateColumn(col, { title: n.trim() }); break; }
          case 'wip-col': { const n = prompt('Лимит WIP (0 — без лимита):', c.wip); if (n !== null && !isNaN(n) && Number(n) >= 0) Store.updateColumn(col, { wip: Math.floor(Number(n)) }); break; }
          case 'del-col': if (confirm('Удалить колонку «' + c.title + '» вместе с задачами?')) Store.deleteColumn(col); break;
        }
      } else if (card) openTask(card.dataset.task);
    });
    main.addEventListener('dragstart', e => {
      const card = e.target.closest('.card');
      if (!card) return;
      dragId = card.dataset.task;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
      setTimeout(() => card.classList.add('dragging'), 0);
    });
    main.addEventListener('dragend', () => {
      dragId = null;
      document.querySelectorAll('.dragging, .drop-hover').forEach(el => el.classList.remove('dragging', 'drop-hover'));
    });
    main.addEventListener('dragover', e => {
      const box = e.target.closest('.cards');
      if (!box || !dragId) return;
      e.preventDefault();
      document.querySelectorAll('.drop-hover').forEach(el => el.classList.remove('drop-hover'));
      box.classList.add('drop-hover');
    });
    main.addEventListener('drop', e => {
      const box = e.target.closest('.cards');
      if (!box || !dragId) return;
      e.preventDefault();
      Store.moveTask(dragId, box.dataset.col, dropTarget(box, e.clientY));
      const p = Store.activeProject();
      const c = p.columns.find(x => x.id === box.dataset.col);
      if (c.wip && Store.columnTasks(c.id).length > c.wip) toast('Превышен лимит WIP в колонке «' + c.title + '»');
    });
  }

  return {
    render, toast, bindBoard, filters,
    setView(v) { view = v; render(); }
  };
})();
