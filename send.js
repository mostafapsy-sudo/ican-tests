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
  /* خانة «من يجيب» — الرابط الذي ينتهي بـ ?r=school يختار المدرسة تلقائيًا */
  function raterField(anchor, cls) {
    const d = document.createElement('div'); if (cls) d.className = cls;
    d.innerHTML = '<label>🙋 من يجيب عن الأسئلة؟ *</label><select id="icanRater" style="width:100%;padding:11px;font-size:16px;border:1px solid #ccc;border-radius:10px;background:#fff;font-family:inherit"><option value="">-- اختر --</option><option value="family">الأسرة (ولي الأمر)</option><option value="school">المدرسة (المعلم / الأخصائي)</option></select>';
    anchor.insertAdjacentElement('beforebegin', d);
    const r = new URLSearchParams(location.search).get('r'); if (r === 'school' || r === 'family') d.querySelector('select').value = r;
  }
  const rater = () => { const e = document.getElementById('icanRater'); return e ? e.value : ''; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const cut = (v, n) => { v = String(v || '').trim(); return /^غير (مدخل|محدد)$/.test(v) ? '' : v.slice(0, n); };
  /* o: { button, container, test, collect() → { child, answers } أو null، say(نص)، done() } */
  function wire(o) {
    const label = o.button.textContent;
    o.button.addEventListener('click', async () => {
      const d = o.collect(); if (!d) return;
      const c = d.child, dob = String(c.dob || '');
      if (!rater()) { o.say('⚠️ اختر من يجيب عن الأسئلة: الأسرة أم المدرسة'); const e = document.getElementById('icanRater'); if (e.offsetParent) { e.scrollIntoView({ behavior: 'smooth', block: 'center' }); e.focus(); } return; }
      if (String(c.name || '').trim().length < 2) { o.say('⚠️ اكتب اسم الطفل كاملًا'); return; }
      if (!/^\d{4}-\d\d-\d\d$/.test(dob) || dob > today() || dob < '1950-01-01') { o.say('⚠️ راجع تاريخ الميلاد، يبدو غير صحيح'); return; }
      o.button.disabled = true; o.button.textContent = '⏳ جارٍ الإرسال...';
      const res = await send({ test: o.test, rater: rater(), child: { name: cut(c.name, 120), gender: /^(أنثى|انثى|f)$/.test(c.gender) ? 'f' : 'm', dob, school: cut(c.school, 150), grade: cut(c.grade, 100), informant: cut(c.informant, 120) }, answers: d.answers });
      o.button.disabled = false; o.button.textContent = label;
      if (res === 'refused') { o.say('❌ تعذر الإرسال. حمّل ملف Excel وأرسله إلى المركز.'); return; }
      if (o.done) o.done();
      o.container.innerHTML = '<div style="text-align:center;padding:26px 10px"><h2 id="doneTitle" style="border:0;margin:0 0 14px"></h2><p id="doneText" style="font-size:18px;line-height:1.9;margin:0 0 20px"></p><button id="againBtn" type="button" style="font:inherit;font-size:17px;font-weight:bold;background:#27ae60;color:#fff;border:0;border-radius:40px;padding:13px 34px;cursor:pointer">➕ تقييم جديد</button></div>';
      const show = ok => {
        document.getElementById('doneTitle').textContent = ok ? '✅ تم الإرسال، شكرًا لك' : '⏳ لا يوجد اتصال بالإنترنت';
        document.getElementById('doneText').textContent = ok ? 'وصلت الإجابات إلى الأخصائي، ويمكنك إغلاق الصفحة.' : 'الإجابات محفوظة على هذا الجهاز ولم تُرسل بعد. اترك الصفحة مفتوحة أو افتحها مرة أخرى عند عودة الإنترنت وستُرسل تلقائيًا.';
      };
      show(res === 'sent'); window.addEventListener('ican-sent', () => { if (!load().length) show(true); });
      document.getElementById('againBtn').onclick = () => location.replace(location.href); window.scrollTo(0, 0);
    });
  }
  window.ICAN = { send, flush, wire, raterField, pending: () => load().length };
  window.addEventListener('online', flush); flush();
})();
