import { demo, uid } from './model.js';

const database = new Promise((resolve, reject) => {
  const open = indexedDB.open('dumas-garage-crm', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('local');
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
export const changes = new BroadcastChannel('dumas-garage-crm');

export async function modify(action, mutation) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('local', 'readwrite');
    const data = tx.objectStore('local');
    const request = data.get('cabinet');
    let state, result, failure;
    request.onsuccess = () => {
      state = request.result || demo();
      try {
        if (mutation) result = mutation(state);
        if (action) {
          const info = typeof action === 'string' ? { label: action } : action;
          const previous = state.audit.find(x => x.entity === info.entity && x.ref === info.ref);
          const op = { id: uid(), time: new Date().toISOString(), ...info, base: info.base ?? previous?.rev ?? 0,
            rev: (info.base ?? previous?.rev ?? 0) + 1, status: 'pending' };
          state.queue.push(op);
          state.audit.unshift({ ...op });
        }
        if (mutation || action || !request.result) data.put(state, 'cabinet');
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.onabort = () => reject(failure || tx.error || new Error('Не удалось сохранить данные.'));
    tx.oncomplete = () => {
      if (mutation || action) changes.postMessage('refresh');
      resolve({ state, result });
    };
  });
}
