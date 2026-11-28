/* Слой доступа к данным (Repository). В прототипе данные лежат в localStorage.
   В промышленной версии реализация заменяется вызовами REST API без изменения остального кода. */
const Storage = {
  KEY: 'agileflow.v1',
  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error('Ошибка чтения данных', e);
      return null;
    }
  },
  save(state) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.error('Ошибка сохранения данных', e);
      return false;
    }
  },
  clear() {
    localStorage.removeItem(this.KEY);
  }
};
