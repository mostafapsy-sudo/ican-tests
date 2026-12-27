/* إرسال إجابات الاختبارات إلى صندوق الوارد (Firestore) — إرسال فقط، بدون أي صلاحية قراءة */
(function () {
  const PROJECT = 'ican-tests-inbox-fa0ed', KEY = 'AIzaSyAkZ-oeSMhIKA282lggZT1PJS40BGW-3qU', PEND = 'ican_pending_v1';
  const DB = `projects/${PROJECT}/databases/(default)/documents`;
  const URL_ = `https://firestore.googleapis.com/v1/${DB}:commit?key=${KEY}`;
  const enc = v => typeof v === 'number' ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: encF(v) } } : { stringValue: String(v) };
  const encF = o => Object.fromEntries(Object.keys(o).map(k => [k, enc(o[k])]));
  const load = () => { try { return JSON.parse(localStorage.getItem(PEND)) || []; } catch (e) { return []; } };
  const store = l => { try { if (l.length) localStorage.setItem(PEND, JSON.stringify(l)); else localStorage.removeItem(PEND); return true; } catch (e) { return false; } };
  const newId = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function post(item) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
    let r;
    try {
      r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ writes: [{ update: { name: `${DB}/submissions/${item.id}`, fields: encF(item.data) }, updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] }] }) });
    } catch (e) { return 'offline'; } finally { clearTimeout(t); }
    return r.ok ? 'sent' : r.status >= 500 || r.status === 429 ? 'offline' : 'refused';
  }
  /* sent = وصل، queued = محفوظ على الجهاز وسيُرسل عند عودة الاتصال، refused = رفض الخادم */
  async function send(data) {
    const item = { id: newId(), data: Object.assign({ v: 1 }, data) }, res = await post(item);
    if (res !== 'offline') return res;
    return store([...load(), item]) ? 'queued' : 'refused';
  }
  let busy = false;
  async function flush() {
    if (busy) return 0; busy = true; let n = 0;
    try { for (const it of load()) { const res = await post(it); if (res === 'offline') break; if (res === 'sent') { n++; store(load().filter(x => x.id !== it.id)); } } } finally { busy = false; }
    if (n) window.dispatchEvent(new CustomEvent('ican-sent', { detail: n }));
    return n;
  }
  window.ICAN = { send, flush, pending: () => load().length };
  window.addEventListener('online', flush); flush();
})();
