/* إرسال إجابات الاختبارات إلى صندوق الوارد (Firestore) — إرسال فقط، بدون أي صلاحية قراءة */
(function () {
  const PROJECT = 'ican-tests-inbox-fa0ed', KEY = 'AIzaSyAkZ-oeSMhIKA282lggZT1PJS40BGW-3qU', PEND = 'ican_pending_v1';
  const DB = `projects/${PROJECT}/databases/(default)/documents`;
  const URL_ = `https://firestore.googleapis.com/v1/${DB}:commit?key=${KEY}`;
  const enc = v => typeof v === 'number' ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: encF(v) } } : { stringValue: String(v) };
  const encF = o => Object.fromEntries(Object.keys(o).map(k => [k, enc(o[k])]));
  /* الرابط الخاص بالطفل: كود عشوائي بعد علامة # (لا يحمل أي بيانات) */
  const TOKEN = (location.hash.match(/^#([0-9a-f]{40})$/) || [])[1] || ''; let INV = null;
  window.addEventListener('hashchange', () => location.reload());
  const load = () => { try { return JSON.parse(localStorage.getItem(PEND)) || []; } catch (e) { return []; } };
  const store = l => { try { if (l.length) localStorage.setItem(PEND, JSON.stringify(l)); else localStorage.removeItem(PEND); return true; } catch (e) { return false; } };
  const newId = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function post(item) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
    let r;
    try {
      r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ writes: [{ update: { name: `${DB}/submissions/${item.id}`, fields: encF(item.data) }, updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] }, ...(item.data.invite ? [{ update: { name: `${DB}/done/${item.id}`, fields: {} }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }] : [])] }) });
    } catch (e) { return 'offline'; } finally { clearTimeout(t); }
    return r.ok ? 'sent' : r.status >= 500 || r.status === 429 ? 'offline' : 'refused';
  }
  /* sent = وصل، queued = محفوظ على الجهاز وسيُرسل عند عودة الاتصال، refused = رفض الخادم */
  async function send(data) {
    const item = { id: data.invite ? `${data.invite}_${data.test}` : newId(), data: Object.assign({ v: data.invite ? 2 : 1 }, data) }, res = await post(item);
    if (res !== 'offline') return res;
    return store([...load().filter(x => x.id !== item.id), item]) ? 'queued' : 'refused';
  }
  /* قراءة مستند واحد معروف الاسم: بيانات الرابط أو علامة «تم الإرسال» فقط */
  async function getDoc(path) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try { const r = await fetch(`https://firestore.googleapis.com/v1/${DB}/${path}?key=${KEY}`, { signal: ctl.signal }); return r.ok ? { ok: true, f: (await r.json()).fields || {} } : { ok: false, missing: r.status === 404 || r.status === 403 }; }
    catch (e) { return { ok: false, offline: true }; } finally { clearTimeout(t); }
  }
  /* حالة الرابط: ok / offline / bad / closed */
  async function invite() {
    const r = await getDoc('invites/' + TOKEN); if (!r.ok) return { state: r.missing ? 'bad' : 'offline' };
    const v = k => { const x = r.f[k] || {}; return x.stringValue ?? x.booleanValue ?? x.timestampValue ?? ((x.arrayValue || {}).values || []).map(a => a.stringValue); };
    INV = { first: v('first'), rater: v('rater'), tests: v('tests') };
    return { state: v('active') === true && new Date(v('expires')) > new Date() ? 'ok' : 'closed', inv: INV };
  }
  async function status(test) { const id = `${TOKEN}_${test}`; if (load().some(x => x.id === id)) return 'queued'; const r = await getDoc('done/' + id); return r.ok ? 'done' : r.missing ? 'open' : 'offline'; }
  const MSG = { offline: ['⏳ لا يوجد اتصال بالإنترنت', 'تأكد من الاتصال ثم اضغط «إعادة المحاولة».'], bad: ['❌ الرابط غير صحيح', 'تأكد من نسخ الرابط كاملًا، أو تواصل مع المركز.'], closed: ['🔒 انتهت صلاحية الرابط', 'برجاء التواصل مع المركز لإرسال رابط جديد.'], done: ['✅ تم إرسال هذا الاختبار من قبل', 'وصلت الإجابات إلى المركز، شكرًا لك.'], queued: ['⏳ الإجابات محفوظة على هذا الجهاز', 'لم تُرسل بعد لعدم وجود اتصال. ستُرسل تلقائيًا عند عودة الإنترنت.'] };
  function screen(k) {
    let o = document.getElementById('icanScreen'); if (!o) { o = document.createElement('div'); o.id = 'icanScreen'; o.dir = 'rtl'; o.style.cssText = 'position:fixed;inset:0;background:#f4f8fb;z-index:9999;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:inherit;color:#1d2a38'; document.body.appendChild(o); }
    const [a, b] = MSG[k] || ['⏳ جارٍ فتح الاختبار...', '']; const bs = 'display:inline-block;margin-top:12px;background:#2980b9;color:#fff;border:0;border-radius:40px;padding:13px 30px;font:inherit;font-weight:bold;text-decoration:none;cursor:pointer';
    o.innerHTML = `<div style="max-width:420px"><h2 id="icanState" style="border:0;margin:0 0 10px">${a}</h2><p style="font-size:18px;line-height:1.8;margin:0">${b}</p>${k === 'offline' ? `<button type="button" onclick="location.reload()" style="${bs}">إعادة المحاولة</button>` : k === 'done' || k === 'queued' ? `<a href="../go/#${TOKEN}" style="${bs}">باقي الاختبارات</a>` : ''}</div>`;
    return o;
  }
  /* تجهيز صفحة الاختبار للرابط الخاص: إخفاء البيانات الشخصية وعرض الاسم الأول فقط */
  async function linked(o) {
    if (!TOKEN) return; screen('load');
    const r = await invite(); if (r.state !== 'ok') { screen(r.state); return; }
    if (!INV.tests.includes(o.test)) { screen('bad'); return; }
    const st = await status(o.test); if (st !== 'open') { screen(st); return; }
    o.hide.forEach(e => { if (e) e.style.setProperty('display', 'none', 'important'); });
    const b = document.createElement('div'); b.id = 'icanChild'; b.style.cssText = 'background:#e3f1ff;color:#173f5f;border-radius:12px;padding:12px 14px;margin:0 0 16px;font-size:17px;line-height:1.7;text-align:center';
    b.innerHTML = '<b></b><br><span style="font-size:14px">إذا لم يكن هو الطفل المقصود، فلا تُكمل وتواصل مع المركز.</span>'; b.firstChild.textContent = `الاختبار خاص بـ: ${INV.first} — ${INV.rater === 'school' ? 'إجابات المدرسة' : 'إجابات الأسرة'}`;
    o.banner.insertAdjacentElement('beforebegin', b); o.prepare(INV.first); document.getElementById('icanScreen').remove();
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
    if (TOKEN) return;
    const d = document.createElement('div'); if (cls) d.className = cls;
    d.innerHTML = '<label>🙋 من يجيب عن الأسئلة؟ *</label><select id="icanRater" style="width:100%;padding:11px;font-size:16px;border:1px solid #ccc;border-radius:10px;background:#fff;font-family:inherit"><option value="">-- اختر --</option><option value="family">الأسرة (ولي الأمر)</option><option value="school">المدرسة (المعلم / الأخصائي)</option></select>';
    anchor.insertAdjacentElement('beforebegin', d);
    const r = new URLSearchParams(location.search).get('r'); if (r === 'school' || r === 'family') d.querySelector('select').value = r;
  }
  const rater = () => { if (TOKEN) return INV ? INV.rater : ''; const e = document.getElementById('icanRater'); return e ? e.value : ''; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const cut = (v, n) => { v = String(v || '').trim(); return /^غير (مدخل|محدد)$/.test(v) ? '' : v.slice(0, n); };
  /* o: { button, container, test, collect() → { child, answers } أو null، say(نص)، done() } */
  function wire(o) {
    const label = o.button.textContent;
    o.button.addEventListener('click', async () => {
      const d = o.collect(); if (!d) return;
      const c = d.child, dob = String(c.dob || '');
      if (!rater()) { o.say('⚠️ اختر من يجيب عن الأسئلة: الأسرة أم المدرسة'); const e = document.getElementById('icanRater'); if (e.offsetParent) { e.scrollIntoView({ behavior: 'smooth', block: 'center' }); e.focus(); } return; }
      if (!TOKEN && String(c.name || '').trim().length < 2) { o.say('⚠️ اكتب اسم الطفل كاملًا'); return; }
      if (!TOKEN && (!/^\d{4}-\d\d-\d\d$/.test(dob) || dob > today() || dob < '1950-01-01')) { o.say('⚠️ راجع تاريخ الميلاد، يبدو غير صحيح'); return; }
      o.button.disabled = true; o.button.textContent = '⏳ جارٍ الإرسال...';
      const res = await send(TOKEN ? { test: o.test, rater: INV.rater, invite: TOKEN, answers: d.answers } : { test: o.test, rater: rater(), child: { name: cut(c.name, 120), gender: /^(أنثى|انثى|f)$/.test(c.gender) ? 'f' : 'm', dob, school: cut(c.school, 150), grade: cut(c.grade, 100), informant: cut(c.informant, 120) }, answers: d.answers });
      o.button.disabled = false; o.button.textContent = label;
      if (res === 'refused' && TOKEN) { const st = await status(o.test); if (st === 'done') { screen('done'); return; } o.say((await invite()).state === 'closed' ? '❌ هذا الرابط مغلق الآن. تواصل مع المركز للحصول على رابط جديد.' : '❌ تعذر الإرسال. حاول مرة أخرى، وإن تكرر ذلك تواصل مع المركز.'); return; }
      if (res === 'refused') { o.say('❌ تعذر الإرسال. حمّل ملف Excel وأرسله إلى المركز.'); return; }
      if (o.done) o.done();
      o.container.innerHTML = '<div style="text-align:center;padding:26px 10px"><h2 id="doneTitle" style="border:0;margin:0 0 14px"></h2><p id="doneText" style="font-size:18px;line-height:1.9;margin:0 0 20px"></p><button id="againBtn" type="button" style="font:inherit;font-size:17px;font-weight:bold;background:#27ae60;color:#fff;border:0;border-radius:40px;padding:13px 34px;cursor:pointer">➕ تقييم جديد</button></div>';
      const show = ok => {
        document.getElementById('doneTitle').textContent = ok ? '✅ تم إرسال الإجابات إلى المركز' : '⏳ لا يوجد اتصال بالإنترنت';
        document.getElementById('doneText').textContent = ok ? 'شكرًا لك، يمكنك إغلاق الصفحة.' : 'الإجابات محفوظة على هذا الجهاز ولم تُرسل بعد. اترك الصفحة مفتوحة أو افتحها مرة أخرى عند عودة الإنترنت وستُرسل تلقائيًا.';
      };
      show(res === 'sent'); window.addEventListener('ican-sent', () => { if (!load().length) show(true); });
      const again = document.getElementById('againBtn');
      if (TOKEN) { if (INV.tests.length > 1) { again.textContent = '➡️ باقي الاختبارات'; again.onclick = () => { location.href = '../go/#' + TOKEN; }; } else again.remove(); } else again.onclick = () => location.replace(location.href);
      window.scrollTo(0, 0);
    });
  }
  window.ICAN = { token: TOKEN, linked, invite, status, screen, send, flush, wire, raterField, pending: () => load().length };
  window.addEventListener('online', flush); flush();
})();
