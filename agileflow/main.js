/* Точка входа: инициализация и привязка глобальных элементов управления. */
document.addEventListener('DOMContentLoaded', () => {
  Store.init();
  Store.subscribe(() => UI.render());
  UI.bindBoard();
  UI.render();

  document.getElementById('search').addEventListener('input', e => { UI.filters.q = e.target.value; UI.render(); });
  document.getElementById('filter-assignee').addEventListener('change', e => { UI.filters.assignee = e.target.value; UI.render(); });
  document.getElementById('filter-priority').addEventListener('change', e => { UI.filters.priority = e.target.value; UI.render(); });
  document.getElementById('current-user').addEventListener('change', e => Store.setCurrentUser(e.target.value));

  document.querySelector('.nav').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) UI.setView(b.dataset.view);
  });

  document.getElementById('project-list').addEventListener('click', e => {
    const open = e.target.closest('[data-proj]');
    const del = e.target.closest('[data-del-proj]');
    if (open) Store.setActiveProject(open.dataset.proj);
    if (del && confirm('Удалить проект вместе со всеми задачами?')) Store.deleteProject(del.dataset.delProj);
  });

  document.getElementById('btn-add-project').addEventListener('click', () => {
    const name = prompt('Название проекта:');
    if (name && name.trim()) Store.createProject(name.trim());
  });

  document.getElementById('btn-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(Store.state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'agileflow-export.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  const file = document.getElementById('import-file');
  document.getElementById('btn-import').addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const f = file.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try { Store.replace(JSON.parse(r.result)); UI.toast('Данные импортированы'); }
      catch (err) { UI.toast('Ошибка импорта: ' + err.message); }
      file.value = '';
    };
    r.readAsText(f);
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    if (confirm('Вернуть демонстрационные данные? Текущие данные будут потеряны.')) Store.reset();
  });
});
