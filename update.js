/* ---------- app updates ----------
   sw.js downloads a new version in the background and keeps it waiting. This module finds it, tells the UI,
   and switches to it when asked. It never reads or writes the user's data. */
const CHECK_EVERY = 60 * 60 * 1000;
export const update = { status: 'idle', current: null, next: null }; // idle | checking | latest | ready | installing | offline | failed | unsupported
let reg = null, notify = () => {}, lastCheck = 0;

const set = (patch) => { Object.assign(update, patch); notify(); };

function versionOf(worker) {
  return new Promise((res) => {
    if (!worker) return res(null);
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => res(e.data);
    setTimeout(() => res(null), 1500); // versions before 0.11 do not answer
    worker.postMessage('version', [ch.port2]);
  });
}

// Wait for a download in progress; false if it failed.
const downloaded = (worker) => new Promise((res) => {
  const look = () => { if (worker.state === 'redundant') res(false); else if (worker.state !== 'installing') res(true); };
  worker.addEventListener('statechange', look); look();
});

async function showWaiting() {
  if (!reg.waiting || !reg.active) return false;
  const next = await versionOf(reg.waiting);
  if (update.status !== 'installing') set({ status: 'ready', next });
  return true;
}

export async function checkForUpdate() {
  if (!reg || update.status === 'checking' || update.status === 'installing') return;
  lastCheck = Date.now();
  set({ status: 'checking' });
  try { await reg.update(); } catch { if (!(await showWaiting())) set({ status: 'offline' }); return; }
  const ok = reg.installing ? await downloaded(reg.installing) : true;
  if (!(await showWaiting())) set({ status: ok ? 'latest' : 'failed' });
}

export function installUpdate() {
  const worker = reg?.waiting;
  if (!worker) return location.reload(); // already switched by another window
  set({ status: 'installing' });
  worker.addEventListener('statechange', () => { if (worker.state === 'activated') location.reload(); });
  worker.postMessage('install');
}

export async function startUpdates(onChange) {
  notify = onChange;
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return set({ status: 'unsupported' });
  try { reg = await navigator.serviceWorker.register('sw.js'); } catch { return set({ status: 'unsupported' }); }
  navigator.serviceWorker.ready.then(async (r) => set({ current: await versionOf(r.active) }));
  checkForUpdate();
  // The installed app can stay open in the background for days, so look again when it comes back.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastCheck > CHECK_EVERY) checkForUpdate(); });
}
