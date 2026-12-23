'use strict';
const KEY = 'fem_v1';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => (n < 0 ? '−' : '') + 'Rs. ' + Math.abs(n).toLocaleString('en-PK', {maximumFractionDigits: 2});
const today = () => L.iso(new Date());
const nice = (s, o = {day:'numeric', month:'short', year:'numeric'}) => L.fromIso(s).toLocaleDateString('en-GB', o);
const defaults = () => ({v:2, expenses:[], budget:250000, cats:L.CATS.map(([id,name]) => ({id,name})), lastBackup:null});
let db = defaults(), view = 'dash', broken = false;
const filters = {month: today().slice(0,7), cat:'', q:''};

const cleanExpense = e => e && typeof e.id === 'string' && L.validDate(e.date) && Number.isFinite(e.amount) && e.amount > 0;
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (!Array.isArray(d.expenses)) throw new Error('bad data');
      db = L.migrate({...defaults(), ...d, v:d.v || 1});
    }
    broken = false;
  } catch (err) {
    broken = true; /* never overwrite data we could not read */
  }
}
function commit(mutate) {
  if (broken) { toast('Saved data could not be read. Nothing was changed.'); return false; }
  load();
  if (broken) return false;
  const before = JSON.stringify(db);
  mutate(db);
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (err) { db = JSON.parse(before); alert('Could not save. iPhone storage may be full, or Private Browsing is on.'); return false; }
}
const catName = id => (db.cats.find(c => c.id === id) || {name:'Other expenses'}).name;
const sorted = list => [...list].sort((a,b) => b.date.localeCompare(a.date) || b.created - a.created);

let toastTimer;
function toast(msg, action, fn) {
  const t = $('#toast');
  t.innerHTML = '<span>'+esc(msg)+'</span>' + (action ? '<button>'+esc(action)+'</button>' : '');
  t.hidden = false;
  if (action) $('button', t).onclick = () => { t.hidden = true; fn(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, action ? 7000 : 2800);
}
const txRow = e => '<button class="tx" data-id="'+esc(e.id)+'"><span><b>'+esc(catName(e.category))+'</b><small>'+nice(e.date)+' · '+esc(e.method)+
  (e.description ? ' · <bdi>'+esc(e.description)+'</bdi>' : '')+'</small></span><em>'+money(e.amount)+'</em></button>';

/* ---------- dashboard ---------- */
function dashboard() {
  const t = today(), ym = t.slice(0,7), pm = L.prevMonth(ym);
  const month = L.inRange(db.expenses, ym+'-01', L.monthEnd(ym));
  const spent = L.sum(month), left = Math.round((db.budget - spent)*100)/100;
  const todayTotal = L.sum(L.inRange(db.expenses, t, t));
  const pct = db.budget ? spent/db.budget*100 : 0;
  const prevFull = L.sum(L.inRange(db.expenses, pm+'-01', L.monthEnd(pm)));
  const sameDay = t === L.monthEnd(ym) ? L.monthEnd(pm) : [pm+'-'+t.slice(8), L.monthEnd(pm)].sort()[0];
  const prevSame = L.sum(L.inRange(db.expenses, pm+'-01', sameDay));
  const ws = L.weekStart(t), days = [...Array(7)].map((_,i) => L.addDays(ws,i));
  const daily = days.map(d => L.sum(L.inRange(db.expenses, d, d)));
  const weekTotal = L.sum(L.inRange(db.expenses, ws, days[6])), max = Math.max(...daily, 1);
  const cats = db.cats.map(c => ({name:c.name, total:L.sum(month.filter(e => e.category === c.id))})).filter(c => c.total).sort((a,b) => b.total-a.total);
  const short = n => n >= 1e5 ? +(n/1e5).toFixed(1)+'L' : n >= 1000 ? +(n/1000).toFixed(1)+'k' : n || '';
  const diff = spent - prevSame;
  const compare = !prevFull ? 'No records for last month yet.' : !prevSame ? 'Nothing was recorded by this date last month.' :
    '<b class="'+(diff > 0 ? 'err' : 'good')+'">'+money(Math.abs(diff))+' '+(diff > 0 ? 'more' : 'less')+'</b> ('+Math.abs(Math.round(diff/prevSame*100))+'%) than by the same date last month.';
  const late = new Date().getHours() >= 22 && !L.inRange(db.expenses, t, t).length;
  const backupDue = db.expenses.length >= 10 && (!db.lastBackup || (Date.now()-db.lastBackup) > 7*864e5);
  return (late ? '<div class="banner">It is after 10 PM and nothing is recorded for today.</div>' : '') +
    (backupDue ? '<div class="banner">No backup in the last 7 days. Go to Settings → Save backup.</div>' : '') +
  '<section class="card"><div class="lbl">Spent this month</div><div class="big" id="kMonth">'+money(spent)+'</div>'+
    '<div class="bar" style="margin:10px 0 8px"><i style="width:'+Math.min(pct,100)+'%;background:'+(pct > 100 ? 'var(--bad)' : pct > 80 ? 'var(--warn)' : 'var(--brand)')+'"></i></div>'+
    '<div class="row lbl"><span>'+Math.round(pct)+'% used</span><span>Budget '+money(db.budget)+'</span></div></section>'+
  '<div class="grid"><section class="card"><div class="lbl">'+(left < 0 ? 'Over budget by' : 'Remaining budget')+'</div><div class="mid '+(left < 0 ? 'err' : 'good')+'" id="kLeft">'+money(Math.abs(left))+'</div></section>'+
    '<section class="card"><div class="lbl">Today\'s expenses</div><div class="mid" id="kToday">'+money(todayTotal)+'</div></section></div>'+
  '<section class="card"><h2>Spending by category</h2>'+ (cats.length ? cats.map(c => '<div class="cat"><div class="row"><span>'+esc(c.name)+'</span><b>'+money(c.total)+'</b></div><div class="bar"><i style="width:'+(c.total/cats[0].total*100)+'%"></i></div></div>').join('') : '<p class="note">No expenses this month. Tap + to add your first.</p>')+'</section>'+
  '<section class="card"><div class="row"><h2>This week</h2><b>'+money(weekTotal)+'</b></div><div class="lbl">'+nice(ws,{day:'numeric',month:'short'})+' – '+nice(days[6])+' · daily average '+money(Math.round(weekTotal/(days.indexOf(t)+1)))+'</div>'+
    '<div class="week">'+days.map((d,i) => '<div><span>'+short(daily[i])+'</span><i style="height:'+(daily[i]/max*85)+'px;opacity:'+(d === t ? 1 : .55)+'"></i><span>'+nice(d,{weekday:'short'})+'</span></div>').join('')+'</div></section>'+
  '<section class="card"><h2>Previous month comparison</h2><div class="row"><span class="lbl">This month so far</span><b>'+money(spent)+'</b></div>'+
    '<div class="row"><span class="lbl">Last month, same period</span><b>'+money(prevSame)+'</b></div><div class="row"><span class="lbl">Last month, full</span><b>'+money(prevFull)+'</b></div><p style="margin:10px 0 0">'+compare+'</p></section>'+
  '<section class="card"><h2>Last 5 transactions</h2>'+(db.expenses.length ? sorted(db.expenses).slice(0,5).map(txRow).join('') : '<p class="note">Nothing recorded yet.</p>')+'</section>';
}

/* ---------- history ---------- */
function historyList() {
  const q = filters.q.toLowerCase();
  const list = sorted(db.expenses).filter(e => (!filters.month || e.date.startsWith(filters.month)) && (!filters.cat || e.category === filters.cat) &&
    (!q || (e.description+' '+e.method+' '+catName(e.category)+' '+e.amount).toLowerCase().includes(q)));
  $('#hist').innerHTML = '<div class="row"><span class="lbl">'+list.length+' transaction'+(list.length === 1 ? '' : 's')+'</span><b>'+money(L.sum(list))+'</b></div>'+
    (list.length ? list.map(txRow).join('') : '<p class="note">No matching transactions.</p>');
}
function history() {
  return '<section class="card"><label for="fm">Month</label><input type="month" id="fm" value="'+filters.month+'">'+
    '<button class="b alt" id="all">'+(filters.month ? 'Show all months' : 'Showing all months')+'</button>'+
    '<label for="fc">Category</label><select id="fc"><option value="">All categories</option>'+db.cats.map(c => '<option value="'+c.id+'"'+(filters.cat === c.id ? ' selected' : '')+'>'+esc(c.name)+'</option>').join('')+'</select>'+
    '<label for="fq">Search</label><input id="fq" type="search" placeholder="Description, method or amount" value="'+esc(filters.q)+'"></section><section class="card" id="hist"></section>';
}

/* ---------- files ---------- */
async function giveFile(data, name, type) {
  const file = new File([data], name, {type});
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (ios && navigator.canShare && navigator.canShare({files:[file]})) {
    try { await navigator.share({files:[file]}); return true; }
    catch (err) { if (err.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

/* ---------- export ---------- */
let period = 'month';
function exportView() {
  const t = today();
  return '<section class="card"><h2>Export to Excel</h2><div class="seg">'+[['day','Daily'],['week','Weekly'],['month','Monthly'],['custom','Custom']].map(([k,n]) => '<button data-p="'+k+'" class="'+(period === k ? 'on' : '')+'">'+n+'</button>').join('')+'</div>'+
    (period === 'day' ? '<label for="xa">Day</label><input type="date" id="xa" value="'+t+'">' :
     period === 'week' ? '<label for="xa">Any day in the week (Monday to Sunday)</label><input type="date" id="xa" value="'+t+'">' :
     period === 'month' ? '<label for="xa">Month</label><input type="month" id="xa" value="'+t.slice(0,7)+'">' :
     '<label for="xa">From</label><input type="date" id="xa" value="'+t.slice(0,8)+'01"><label for="xb">To</label><input type="date" id="xb" value="'+t+'">')+
    '<p class="status" id="xinfo"></p><button class="b" id="xgo">Export .xlsx file</button><p class="note">On iPhone, choose “Save to Files” in the share sheet. The file has an Expenses sheet and a Summary sheet.</p></section>';
}
function range() {
  const a = $('#xa').value;
  if (!a) return null;
  if (period === 'day') return [a,a];
  if (period === 'week') return [L.weekStart(a), L.addDays(L.weekStart(a),6)];
  if (period === 'month') return [a+'-01', L.monthEnd(a)];
  const b = $('#xb').value;
  return b && a <= b ? [a,b] : null;
}
function exportInfo() {
  const r = range(), list = r ? L.inRange(db.expenses, ...r) : [];
  $('#xinfo').textContent = !r ? 'Choose a valid date range (From must not be after To).' : nice(r[0])+' – '+nice(r[1])+': '+list.length+' transactions, '+money(L.sum(list));
  $('#xgo').disabled = !r;
}

/* ---------- settings ---------- */
function settings() {
  return '<section class="card"><h2>Monthly budget</h2><label for="sb">Amount in PKR (resets on the 1st)</label><input id="sb" inputmode="numeric" value="'+db.budget+'"><button class="b" id="saveBudget">Save budget</button><p class="note">Expense owner: Myself</p></section>'+
  '<section class="card"><h2>10 PM daily reminder</h2><p class="note">A web app cannot ring your iPhone while it is closed, so the reminder lives in your Calendar.</p><button class="b" id="ics">Add 10 PM reminder to Calendar</button>'+
    '<p class="note">If nothing opens: in the iPhone Reminders app, create “Record today\'s expenses”, set today at 10:00 PM, and set Repeat to Daily.</p></section>'+
  '<section class="card"><h2>Backup and restore</h2><p class="note">Last backup: '+(db.lastBackup ? nice(L.iso(new Date(db.lastBackup))) : 'never')+' · '+db.expenses.length+' transactions stored on this iPhone.</p>'+
    '<button class="b" id="backup">Save backup</button><label for="restore">Restore from a backup file (adds missing records, keeps current ones)</label><input type="file" id="restore" accept=".json,application/json"></section>'+
  '<section class="card"><h2>Category names</h2><p class="note">There are '+db.cats.length+' categories. Rename any of them.</p>'+db.cats.map(c => '<input style="margin-top:8px" data-cat="'+c.id+'" value="'+esc(c.name)+'" maxlength="40" aria-label="Category name">').join('')+'<button class="b" id="saveCats">Save names</button></section>'+
  '<section class="card"><h2>Delete everything</h2><button class="b danger" id="wipe">Delete all expenses</button></section>';
}

/* ---------- add / edit sheet with voice ---------- */
let rec = null, sessions = 0, lang = 'en-US', voiceToken = 0;
function openForm(id) {
  const old = db.expenses.find(e => e.id === id);
  const e = old || {date:today(), amount:'', category:'', method:'Cash', description:''};
  const opt = (v,n,sel) => '<option value="'+esc(v)+'"'+(v === sel ? ' selected' : '')+'>'+esc(n)+'</option>';
  $('#sheet').innerHTML = '<div class="row"><h2 style="margin:0">'+(old ? 'Edit expense' : 'Add expense')+'</h2><button class="b alt" style="width:auto;margin:0" id="close">Close</button></div>'+
    '<div class="voice" style="margin-top:12px"><div class="seg"><button type="button" data-l="en-US" class="'+(lang === 'en-US' ? 'on' : '')+'">English</button><button type="button" data-l="ur-PK" class="'+(lang === 'ur-PK' ? 'on' : '')+'">اردو Urdu</button></div>'+
    '<button type="button" class="b" id="mic">🎤 Tap and speak</button>'+
    '<textarea id="heard" dir="auto" aria-label="Spoken text" placeholder="e.g. Yesterday 2500 rupees petrol by debit card"></textarea>'+
    '<button type="button" class="b alt" id="fill">Fill the form from this text</button><p class="status" id="vstatus" role="status"></p></div>'+
    '<form id="f" novalidate><label for="fa">Amount (PKR)</label><input id="fa" inputmode="decimal" autocomplete="off" value="'+e.amount+'" placeholder="0">'+
    '<label for="fd">Date</label><input type="date" id="fd" value="'+e.date+'">'+
    '<label for="fcat">Category</label><select id="fcat">'+opt('','Choose a category',e.category)+db.cats.map(c => opt(c.id,c.name,e.category)).join('')+'</select>'+
    '<label for="fp">Payment method</label><select id="fp">'+L.METHODS.map(m => opt(m,m,e.method)).join('')+'</select>'+
    '<label for="fx">Description</label><input id="fx" dir="auto" maxlength="200" value="'+esc(e.description)+'">'+
    '<label for="fo">Expense owner</label><input id="fo" value="Myself" readonly>'+
    '<p class="status err" id="ferr" role="alert"></p><button class="b" type="submit">'+(old ? 'Save changes' : 'Save expense')+'</button>'+
    (old ? '<button type="button" class="b danger" id="del">Delete expense</button>' : '')+'</form>';
  $('#overlay').hidden = false; $('#sheet').scrollTop = 0; document.body.style.overflow = 'hidden';

  $('#close').onclick = closeForm;
  $('#sheet').querySelectorAll('[data-l]').forEach(b => b.onclick = () => {
    lang = b.dataset.l;
    $('#sheet').querySelectorAll('[data-l]').forEach(x => x.classList.toggle('on', x === b));
    say(lang === 'ur-PK' ? 'Apple dictation does not list Urdu, so this button may not work on iPhone. An Urdu voice keyboard can type into the box above.' : '', 'warn');
  });
  $('#mic').onclick = listen;
  $('#fill').onclick = () => fill($('#heard').value);
  $('#f').onsubmit = ev => {
    ev.preventDefault();
    const raw = $('#fa').value.replace(/,/g,'').trim().replace(/[۰-۹]/g, c => c.charCodeAt(0)-0x06F0);
    const amount = Math.round(Number(raw)*100)/100;
    const date = $('#fd').value, category = $('#fcat').value;
    const problem = !(amount > 0 && amount < 1e10) ? 'Enter an amount greater than zero.' : !L.validDate(date) ? 'Choose a date.' : !category ? 'Choose a category.' : '';
    if (problem) { $('#ferr').textContent = problem; return; }
    const item = {id: old ? old.id : Date.now().toString(36)+Math.random().toString(36).slice(2,8), date, amount, category, method:$('#fp').value,
      description:$('#fx').value.trim(), owner:'Myself', created: old ? old.created : Date.now(), updated:Date.now()};
    if (commit(d => { const i = d.expenses.findIndex(x => x.id === item.id); if (i < 0) d.expenses.push(item); else d.expenses[i] = item; })) {
      closeForm(); toast(old ? 'Changes saved' : 'Saved '+money(amount));
    }
  };
  if (old) $('#del').onclick = () => {
    if (!confirm('Delete this expense of '+money(old.amount)+'?')) return;
    if (commit(d => d.expenses = d.expenses.filter(x => x.id !== old.id))) {
      closeForm(); toast('Expense deleted', 'Undo', () => { if (commit(d => d.expenses.push(old))) render(); });
    }
  };
}
function closeForm() {
  voiceToken++;
  if (rec) { rec.onresult = rec.onerror = rec.onend = null; try { rec.abort(); } catch (e) {} rec = null; }
  $('#overlay').hidden = true; document.body.style.overflow = ''; render();
}
function say(msg, cls = '') { const s = $('#vstatus'); if (s) { s.textContent = msg; s.className = 'status '+cls; } }
function fill(text) {
  if (!text.trim()) { say('Speak or type something first.', 'warn'); return; }
  const p = L.parseExpense(text, today(), db.cats), missing = [];
  if (p.date) $('#fd').value = p.date;
  if (p.amount) $('#fa').value = p.amount; else missing.push('amount');
  if (p.category) $('#fcat').value = p.category; else missing.push('category');
  if (p.method) $('#fp').value = p.method;
  $('#fx').value = p.description.slice(0,200);
  const assumed = [!p.date && 'date', !p.method && 'payment method'].filter(Boolean);
  say((missing.length ? 'Please fill in: '+missing.join(', ')+'. ' : 'Form filled. Check it, then tap Save. ') + (assumed.length ? 'Not heard, so unchanged: '+assumed.join(', ')+'.' : ''), missing.length ? 'warn' : 'good');
}
function listen() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const fallback = 'Tap inside the text box, use the 🎤 on your iPhone keyboard, then tap “Fill the form”.';
  if (!SR) { say('Voice recognition is not available here. '+fallback, 'warn'); return; }
  if (rec) return;
  const token = ++voiceToken, ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  let got = '', watchdog;
  const done = () => { clearTimeout(watchdog); rec = null; const m = $('#mic'); if (m) m.textContent = '🎤 Tap and speak'; };
  const start = () => {
    if (token !== voiceToken) return;
    const r = new SR(); rec = r; sessions++;
    r.lang = lang; r.continuous = false; r.interimResults = true;
    r.onresult = ev => { got = [...ev.results].map(x => x[0].transcript).join(' '); $('#heard').value = got; clearTimeout(watchdog); };
    r.onerror = ev => {
      const why = {'not-allowed':'Microphone permission was refused.', 'service-not-allowed':'Speech service is off. Turn on Dictation and Siri in iPhone Settings.',
        'language-not-supported':'This iPhone does not support that speech language.', 'network':'Speech recognition needs internet here.', 'no-speech':'No speech was heard.'}[ev.error] || 'Voice input failed.';
      say(why+' '+fallback, 'err'); got = '';
    };
    r.onend = () => { done(); if (got) fill(got); else if (!$('#vstatus').classList.contains('err')) say('Nothing was heard. '+fallback, 'warn'); };
    try { r.start(); $('#mic').textContent = 'Listening… speak now'; say(''); } catch (e) { done(); say('Could not start the microphone. '+fallback, 'err'); return; }
    watchdog = setTimeout(() => { if (rec === r && !got) { r.onresult = r.onerror = r.onend = null; done(); say('The microphone is not returning words. '+fallback, 'warn'); } }, 10000);
  };
  /* iOS 27 can go deaf after the first session; a short spoken cue before later sessions helps (WebKit bug 321436). */
  if (ios && sessions > 0 && window.speechSynthesis) {
    rec = {abort() { speechSynthesis.cancel(); }};
    let began = false; const go = () => { if (!began) { began = true; start(); } };
    const u = new SpeechSynthesisUtterance('Go'); u.lang = 'en-US'; u.onend = go; u.onerror = go;
    say('Wait for “Go”…'); speechSynthesis.speak(u); setTimeout(go, 2500);
  } else start();
}

/* ---------- render and events ---------- */
const TITLES = {dash:'Dashboard', history:'History', export:'Export', settings:'Settings'};
function render() {
  $('#title').textContent = TITLES[view];
  $('#sub').textContent = new Date().toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
  $('#main').innerHTML = (broken ? '<div class="banner err">Saved data could not be read, so saving is paused to protect it. <button class="b alt" id="rescue">Save a copy of the raw data</button></div>' : '') +
    ({dash:dashboard, history, export:exportView, settings})[view]();
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  if (broken) $('#rescue').onclick = () => giveFile(localStorage.getItem(KEY), 'expenses-raw-data.json', 'application/json');
  if (view === 'history') {
    historyList();
    $('#fm').onchange = e => { filters.month = e.target.value; render(); };
    $('#all').onclick = () => { filters.month = ''; render(); };
    $('#fc').onchange = e => { filters.cat = e.target.value; historyList(); };
    $('#fq').oninput = e => { filters.q = e.target.value; historyList(); };
  }
  if (view === 'export') {
    $('#main').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { period = b.dataset.p; render(); });
    $('#xa').oninput = exportInfo; if ($('#xb')) $('#xb').oninput = exportInfo;
    exportInfo();
    $('#xgo').onclick = () => {
      const r = range(); if (!r) return;
      if (!L.inRange(db.expenses, ...r).length && !confirm('There are no expenses in this period. Export an empty report?')) return;
      giveFile(L.buildXlsx(db.expenses, r[0], r[1], db.cats), 'expenses_'+period+'_'+r[0]+'_to_'+r[1]+'.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    };
  }
  if (view === 'settings') {
    $('#saveBudget').onclick = () => {
      const n = Number($('#sb').value.replace(/,/g,''));
      if (!(n > 0 && n < 1e10)) { toast('Enter a budget greater than zero'); return; }
      if (commit(d => d.budget = Math.round(n))) toast('Budget saved');
    };
    $('#ics').onclick = () => giveFile(L.reminderIcs(today()), 'daily-reminder-10pm.ics', 'text/calendar');
    $('#backup').onclick = async () => {
      const stamp = Date.now();
      if (await giveFile(JSON.stringify({...db, lastBackup:stamp}), 'expense-backup-'+today()+'.json', 'application/json')) { commit(d => d.lastBackup = stamp); render(); toast('Backup created. Keep it in iCloud Drive.'); }
    };
    $('#restore').onchange = async ev => {
      const f = ev.target.files[0]; if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!Array.isArray(d.expenses)) throw new Error();
        L.migrate(d);
        const have = new Set(db.expenses.map(e => e.id));
        const add = d.expenses.filter(e => cleanExpense(e) && !have.has(e.id) && have.add(e.id));
        if (!confirm('Restore '+add.length+' transactions that are not on this iPhone?')) return;
        if (commit(x => {
          x.expenses.push(...add.map(e => ({id:e.id, date:e.date, amount:e.amount, category:L.CATS.some(c => c[0] === e.category) ? e.category : 'other',
            method:L.METHODS.includes(e.method) ? e.method : 'Other', description:String(e.description || ''), owner:'Myself', created:+e.created || Date.now(), updated:+e.updated || Date.now()})));
          if (!have.size || x.expenses.length === add.length) { if (d.budget > 0) x.budget = +d.budget; if (Array.isArray(d.cats)) x.cats = x.cats.map(c => ({id:c.id, name:String((d.cats.find(o => o.id === c.id) || c).name)})); }
        })) { render(); toast('Restored '+add.length+' transactions'); }
      } catch (e) { alert('That file is not a valid expense backup.'); }
    };
    $('#saveCats').onclick = () => {
      const names = [...document.querySelectorAll('[data-cat]')].map(i => ({id:i.dataset.cat, name:i.value.trim()}));
      if (names.some(n => !n.name)) { toast('Category names cannot be empty'); return; }
      if (commit(d => d.cats = names)) toast('Category names saved');
    };
    $('#wipe').onclick = () => {
      if (!confirm('Delete ALL expenses from this iPhone? Save a backup first.') || !confirm('This cannot be undone. Delete everything?')) return;
      if (commit(d => d.expenses = [])) { render(); toast('All expenses deleted'); }
    };
  }
}
$('#nav').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.v === 'add') { openForm(); return; }
  view = b.dataset.v; render(); window.scrollTo(0,0);
};
$('#main').onclick = e => { const b = e.target.closest('.tx'); if (b) openForm(b.dataset.id); };
const refresh = () => { if ($('#overlay').hidden && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { load(); render(); } };
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
window.addEventListener('storage', refresh);
let stamp = today()+new Date().getHours();
setInterval(() => { const s = today()+new Date().getHours(); if (s !== stamp) { stamp = s; refresh(); } }, 30000);

load(); render();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
