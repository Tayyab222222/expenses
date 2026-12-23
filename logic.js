/* Pure logic: categories, dates, voice-text parsing, Excel writer, calendar reminder. */
(function (root) {
'use strict';
const CATS = [
 ['grocery','Daily grocery'],['household','Household items'],['fuel','Fuel'],['vehicle','Vehicle maintenance'],
 ['electricity','Electricity'],['gas','Gas'],['water','Water'],
 ['ali_fee','Ali Fee'],['umer_fee','Umer Fee'],['pinky_fee','Pinky Fee'],['lizoo_fee','Lizoo Fee'],
 ['education','Children & education'],['medical','Medical & health'],['food','Restaurants & food'],
 ['shopping','Shopping & clothing'],['personal','Personal expenses'],['family','Family expenses'],
 ['mobile','Mobile & internet'],['house','House maintenance'],['charity','Charity & Zakat'],['other','Other expenses']];
const CHILDREN = [['ali_fee',/ (ali|علی) /],['umer_fee',/ (umer|umar|عمر) /],['pinky_fee',/ (pinky|pinki|پنکی) /],['lizoo_fee',/ (lizoo|lizu|lizzu|لیزو) /]];
const METHODS = ['Cash','Debit card','Bank transfer','EasyPaisa','Other'];

const pad = n => String(n).padStart(2,'0');
const iso = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const fromIso = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y,m-1,d,12); };
const addDays = (s,n) => { const d = fromIso(s); d.setDate(d.getDate()+n); return iso(d); };
const weekStart = s => addDays(s, -((fromIso(s).getDay()+6)%7));
const monthEnd = ym => { const [y,m] = ym.split('-').map(Number); return ym+'-'+pad(new Date(y,m,0).getDate()); };
const prevMonth = ym => { const [y,m] = ym.split('-').map(Number); return iso(new Date(y,m-2,1,12)).slice(0,7); };
const validDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && iso(fromIso(s)) === s;
const sum = list => list.reduce((a,e) => a + Math.round(e.amount*100), 0) / 100;
const inRange = (list,a,b) => list.filter(e => e.date >= a && e.date <= b);

/* ---------- voice parsing ---------- */
function normalize(t) {
  return String(t).toLowerCase()
    .replace(/[۰-۹]/g, c => c.charCodeAt(0)-0x06F0).replace(/[٠-٩]/g, c => c.charCodeAt(0)-0x0660)
    .replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[هۀة]/g,'ہ')
    .replace(/[\u200b-\u200f\u064b-\u0652]/g,'').replace(/[٬]/g,',').replace(/٫/g,'.')
    .replace(/(\d),(?=\d)/g,'$1')
    .replace(/\brs\.?(?=\s|\d|$)/g,' rs ')
    .replace(/(\d)(?!(?:st|nd|rd|th)\b)([^\d\s.\/-])/g,'$1 $2').replace(/([^\d\s.\/-])(\d)/g,'$1 $2')
    .replace(/[!?,;:()"'۔،؟]|\.(?!\d)/g,' ').replace(/-(?!\d)|(?<!\d)-/g,' ')
    .replace(/\s+/g,' ').trim();
}
const words = s => s.split(' ').reduce((o,p) => { const [k,v] = p.split(':'); o[k] = +v; return o; }, {});
const UNITS = words('zero:0 one:1 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 ten:10 eleven:11 twelve:12 thirteen:13 fourteen:14 fifteen:15 sixteen:16 seventeen:17 eighteen:18 nineteen:19 twenty:20 thirty:30 forty:40 fifty:50 sixty:60 seventy:70 eighty:80 ninety:90');
const URDU = 'ایک دو تین چار پانچ چھ سات آٹھ نو دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس بیس اکیس بائیس تیئس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس تیس اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس اڑتیس انتالیس چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس پچاس اکاون باون ترپن چون پچپن چھپن ستاون اٹھاون انسٹھ ساٹھ اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ سڑسٹھ اڑسٹھ انہتر ستر اکہتر بہتر تہتر چوہتر پچہتر چھہتر ستتر اٹھہتر اناسی اسی اکیاسی بیاسی تراسی چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی نوے اکانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے اٹھانوے ننانوے'.split(' ');
URDU.forEach((w,i) => UNITS[normalize(w)] = i+1);
UNITS['چھے'] = 6;
/* Roman Urdu words only count next to a multiplier, because "do", "no" etc. are also English. */
const ROMAN = words('ek:1 aik:1 do:2 teen:3 char:4 chaar:4 panch:5 paanch:5 che:6 chay:6 saat:7 aath:8 nau:9 das:10 pandra:15 bees:20 pachees:25 pachis:25 tees:30 chalees:40 pachas:50 pachaas:50 saath:60 sattar:70 assi:80 nawway:90 dedh:1.5 derh:1.5 dhai:2.5');
UNITS['ڈیڑھ'] = 1.5; UNITS['ڈھائی'] = 2.5;
const MULT = {hundred:100,sau:100,'سو':100,thousand:1000,hazar:1000,hazaar:1000,k:1000,'ہزار':1000,lakh:1e5,lac:1e5,lacs:1e5,lakhs:1e5,'لاکھ':1e5,million:1e6,crore:1e7,'کروڑ':1e7};
const MODS = {'سوا':.25,'ساڑھے':.5,'پونے':-.25,sawa:.25,sarhay:.5,sade:.5,paune:-.25};
const CURRENCY = ['rs','rupees','rupee','pkr','rupay','rupaye','rupai','روپے','روپیہ','روپیے','روپئے','روپیا'];

function findAmount(t) {
  const tk = t.split(' '), found = [];
  const isNum = w => /^\d+(\.\d+)?$/.test(w);
  const startsNumber = i => {
    const w = tk[i];
    if (w === undefined) return false;
    if (isNum(w) || w in UNITS || w in MODS) return true;
    if (w in ROMAN) return tk[i+1] in MULT;
    if (w in MULT) return w !== 'k' && w !== 'سو' ? true : tk[i+1] in MULT;
    return false;
  };
  for (let i = 0; i < tk.length; i++) {
    if (!startsNumber(i)) continue;
    let total = 0, cur = null, mod = 0, j = i, strong = false;
    for (; j < tk.length; j++) {
      const w = tk[j];
      if (isNum(w)) { if (cur && cur % 100) break; cur = (cur||0) + +w; strong = true; }
      else if (w in MODS) mod = MODS[w];
      else if (w in MULT) {
        const base = (cur || 1) + mod; mod = 0; strong = true;
        if (MULT[w] === 100) cur = base * 100; else { total += base * MULT[w]; cur = null; }
      }
      else if (w in UNITS || (w in ROMAN && tk[j+1] in MULT)) {
        if (cur !== null && cur % 100 && !(cur >= 20 && cur % 10 === 0 && UNITS[w] < 10)) break;
        cur = (cur||0) + (w in UNITS ? UNITS[w] : ROMAN[w]);
      }
      else if ((w === 'and' || w === 'اور') && j > i && tk[j-1] in MULT && startsNumber(j+1)) continue;
      else break;
    }
    const value = Math.round((total + (cur||0) + (cur === null && !total ? mod : 0)) * 100) / 100;
    const money = CURRENCY.includes(tk[j]) || CURRENCY.includes(tk[i-1]);
    const verb = ['spent','paid','amount','رقم','خرچ'].includes(tk[i-1]);
    if (value > 0) found.push({value, score: (money?100:0) + (verb?50:0) + (strong?10:0), at:i});
    i = Math.max(i, j-1);
  }
  found.sort((a,b) => b.score - a.score || b.value - a.value);
  return found.length ? found[0].value : null;
}

const MONTHS = [['january','jan','جنوری'],['february','feb','فروری'],['march','مارچ'],['april','اپریل'],['may','مئی'],['june','جون'],['july','جولائی'],['august','aug','اگست'],['september','sept','sep','ستمبر'],['october','oct','اکتوبر'],['november','nov','نومبر'],['december','dec','دسمبر']];
function findDate(t, today) {
  const s = ' '+t+' ', year = +today.slice(0,4);
  const cut = (m, date) => ({date, rest: s.replace(m, ' ').trim()});
  const make = (y,m,d) => { const v = y+'-'+pad(m)+'-'+pad(d); return validDate(v) ? v : null; };
  let m;
  if ((m = s.match(/ (\d{4})-(\d\d?)-(\d\d?) /)) && make(+m[1],+m[2],+m[3])) return cut(m[0], make(+m[1],+m[2],+m[3]));
  if ((m = s.match(/ (\d\d?)[\/-](\d\d?)(?:[\/-](\d{4}))? /)) && make(+(m[3]||year),+m[2],+m[1])) return cut(m[0], make(+(m[3]||year),+m[2],+m[1]));
  const names = MONTHS.flat().map(normalize).join('|');
  const num = n => MONTHS.findIndex(a => a.map(normalize).includes(n)) + 1;
  let d, mo, y;
  if ((m = s.match(new RegExp(' (\\d\\d?)(?:st|nd|rd|th)?(?: of)? ('+names+')(?: (20\\d\\d))?(?= )')))) { d=+m[1]; mo=num(m[2]); y=m[3]; }
  else if ((m = s.match(new RegExp(' ('+names+') (\\d\\d?)(?:st|nd|rd|th)?(?: (20\\d\\d))?(?= )')))) { d=+m[2]; mo=num(m[1]); y=m[3]; }
  if (m && mo) {
    let v = make(+(y||year),mo,d);
    if (v && !y && v > today) v = make(year-1,mo,d);
    if (v) return cut(m[0], v);
  }
  const rel = [[/ (day before yesterday|پرسوں|parson) /,-2],[/ (yesterday|گزشتہ کل|کل|kal) /,-1],[/ (today|آج|aaj) /,0]];
  for (const [re,n] of rel) if ((m = s.match(re))) return cut(m[0], addDays(today,n));
  if ((m = s.match(/ (\d\d?) ?(?:days? ago|دن پہلے) /))) return cut(m[0], addDays(today,-m[1]));
  if ((m = s.match(/ (?:on (?:the )?)?(\d\d?)(?:st|nd|rd|th) /) || s.match(/ (\d\d?) تاریخ /))) {
    const v = make(year, +today.slice(5,7), +m[1]);
    if (v && v <= today) return cut(m[0], v);
  }
  return {date:null, rest:t};
}

const METHOD_WORDS = [
 ['EasyPaisa',['easypaisa','easy paisa','easy pesa','easypesa','ایزی پیسہ','ایزی پیسا','ایزی پیسے','ایزیپیسہ','ایزیپیسا']],
 ['Bank transfer',['bank transfer','online transfer','bank','transfer','بینک','ٹرانسفر']],
 ['Debit card',['debit card','debit','atm card','card','ڈیبٹ کارڈ','ڈیبٹ','کارڈ']],
 ['Cash',['cash','naqad','کیش','نقد','نقدی']],
 ['Other',['credit card','cheque','check','jazzcash','jazz cash','other method','کریڈٹ کارڈ','چیک','جاز کیش']]];
const CAT_WORDS = {
 grocery:'daily grocery,grocery,groceries,ration,vegetables,vegetable,fruit,fruits,milk,flour,atta,rice,sugar,meat,chicken,kiryana,sabzi,doodh,سبزی,سبزیاں,پھل,دودھ,آٹا,چاول,چینی,گوشت,مرغی,راشن,سودا,سودا سلف,کریانہ,گروسری',
 household:'household,detergent,soap,cleaning,crockery,utensils,صابن,برتن,صفائی',
 fuel:'petrol,diesel,fuel,cng,پیٹرول,پٹرول,ڈیزل',
 vehicle:'vehicle maintenance,car,bike,motorcycle,vehicle,tyre,tire,oil change,engine oil,mechanic,car wash,car service,car repair,bike repair,bike service,گاڑی,موٹر سائیکل,بائیک,ٹائر,مکینک',
 electricity:'electricity,electric bill,electricity bill,iesco,wapda,bijli,بجلی,بجلی کا بل',
 gas:'gas,gas bill,sui gas,gas cylinder,lpg,گیس,گیس کا بل',
 water:'water,water bill,پانی,پانی کا بل',
 education:'school,school fee,school fees,college,university,tuition,academy,books,book,stationery,uniform,children,child,kids,education,toys,اسکول,سکول,کالج,یونیورسٹی,ٹیوشن,اکیڈمی,فیس,کتاب,کتابیں,کاپی,یونیفارم,بچوں,بچے,تعلیم,کھلونے',
 medical:'medical,medicine,medicines,doctor,hospital,clinic,pharmacy,lab,lab test,dentist,health,checkup,dawai,دوا,دوائی,دوائیاں,ادویات,ڈاکٹر,ہسپتال,کلینک,فارمیسی,ٹیسٹ,علاج,صحت',
 food:'restaurant,food,lunch,dinner,breakfast,pizza,burger,biryani,cafe,coffee,tea,chai,takeaway,foodpanda,snacks,khana,کھانا,کھانے,ریسٹورنٹ,ہوٹل,لنچ,ڈنر,ناشتہ,بریانی,پیزا,برگر,چائے',
 shopping:'shopping,clothes,clothing,shirt,shirts,dresses,suits,shoes,dress,suit,fabric,tailor,jacket,kapray,کپڑے,کپڑا,شاپنگ,جوتے,جوتا,سوٹ,قمیض,درزی,جیکٹ',
 personal:'personal,haircut,barber,salon,gym,perfume,cosmetics,ذاتی,حجام,نائی,سیلون,بال کٹوائے,جم,پرفیوم',
 family:'family,parents,mother,father,wife,gift,wedding,eidi,relatives,outing,خاندان,فیملی,والدین,امی,ابو,بیوی,تحفہ,شادی,عیدی,رشتہ دار',
 mobile:'mobile,phone,internet,wifi,wi fi,broadband,ptcl,recharge,easyload,sim,data package,mobile bill,phone bill,internet bill,jazz load,موبائل,فون,انٹرنیٹ,وائی فائی,ریچارج,ایزی لوڈ,لوڈ,پیکج',
 house:'house maintenance,home repair,plumber,electrician,carpenter,painter,paint,repair,renovation,maintenance,ac service,مرمت,پلمبر,الیکٹریشن,بڑھئی,رنگ,پینٹ,گھر کی مرمت',
 charity:'charity,zakat,sadqa,sadaqah,donation,khairat,زکوۃ,زکات,صدقہ,خیرات,عطیہ',
 other:'miscellaneous,other expense,other expenses,متفرق,دیگر'
};
const phraseList = str => str.split(',').map(normalize);
function findCategory(t, cats) {
  const s = ' '+t+' ';
  if (/ (fee|fees|فیس) /.test(s)) { const kid = CHILDREN.find(([,re]) => re.test(s)); if (kid) return kid[0]; }
  for (const c of cats) if (s.includes(' '+normalize(c.name)+' ')) return c.id;
  if (/ (petrol|diesel|cng|fuel|پیٹرول|پٹرول|ڈیزل) /.test(s) && !/ (service|repair|tyre|tire|oil change|mechanic) /.test(s)) return 'fuel';
  let best = null, score = 0;
  for (const c of cats) {
    let n = 0;
    for (const k of phraseList(CAT_WORDS[c.id] || '')) if (s.includes(' '+k+' ')) n += 10 + k.length;
    if (n > score) { score = n; best = c.id; }
  }
  return best;
}
function findMethod(t) {
  const s = (' '+t+' ').replace(' ایزی لوڈ ',' ').replace(/ (سم|sim) (کارڈ|card) /,' ');
  if (/ (credit card|کریڈٹ کارڈ|jazz ?cash|جاز کیش) /.test(s)) return 'Other';
  for (const [m,list] of METHOD_WORDS) if (list.some(k => s.includes(' '+normalize(k)+' '))) return m;
  return null;
}
/* Move records saved with the first version's combined categories, judging by their description. */
const OLD_NAMES = ['Household & groceries','Fuel & vehicle maintenance','Electricity, gas & water'];
function migrate(d) {
  const oldData = !(d.v >= 2);
  d.expenses = d.expenses.map(e => {
    const s = ' '+normalize(e.description || '')+' ';
    if (e.category === 'utilities') return {...e, category: / (gas|lpg|گیس) /.test(s) ? 'gas' : / (water|پانی) /.test(s) ? 'water' : 'electricity'};
    if (oldData && e.category === 'fuel' && findCategory(normalize(e.description || ''), CATS.map(([id,name]) => ({id,name}))) === 'vehicle') return {...e, category:'vehicle'};
    return e;
  });
  const saved = d.cats || [];
  d.cats = CATS.map(([id,name]) => { const o = saved.find(c => c.id === id); return {id, name: o && !OLD_NAMES.includes(o.name) ? o.name : name}; });
  d.v = 2;
  return d;
}
function parseExpense(text, today, cats) {
  cats = cats || CATS.map(([id,name]) => ({id,name}));
  const t = normalize(text);
  const d = findDate(t, today);
  const said = String(text).match(/(?:description|note|تفصیل)\s*[:\-]?\s*(.+)$/i);
  return {date:d.date, amount:findAmount(d.rest), category:findCategory(d.rest, cats), method:findMethod(d.rest),
          description:(said ? said[1] : String(text)).trim()};
}

/* ---------- minimal .xlsx writer (zip, no compression) ---------- */
const CRC = new Int32Array(256).map((_,n) => { for (let k=0;k<8;k++) n = n&1 ? 0xEDB88320 ^ (n>>>1) : n>>>1; return n; });
const crc32 = b => { let c = -1; for (const x of b) c = CRC[(c^x)&255] ^ (c>>>8); return (c^-1)>>>0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
  const bytes = arr => { const o = []; for (const [v,n] of arr) for (let i=0;i<n;i++) o.push((v>>>(8*i))&255); return new Uint8Array(o); };
  for (const [name,text] of files) {
    const n = enc.encode(name), d = enc.encode(text), crc = crc32(d);
    const common = [[20,2],[0x800,2],[0,2],[0,2],[0x21,2],[crc,4],[d.length,4],[d.length,4],[n.length,2],[0,2]];
    parts.push(bytes([[0x04034b50,4],...common]), n, d);
    central.push(bytes([[0x02014b50,4],[20,2],...common,[0,2],[0,2],[0,2],[0,4],[offset,4]]), n);
    offset += 30 + n.length + d.length;
  }
  const size = central.reduce((a,p) => a+p.length, 0);
  const all = [...parts, ...central, bytes([[0x06054b50,4],[0,2],[0,2],[files.length,2],[files.length,2],[size,4],[offset,4],[0,2]])];
  const out = new Uint8Array(all.reduce((a,p) => a+p.length, 0)); let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}
const xml = s => String(s).replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
/* cell: string | number | {v, s} ; styles: 1 bold header, 2 date, 3 money, 4 bold money */
function sheetXml(rows, widths, filterCols) {
  const col = i => String.fromCharCode(65+i);
  const body = rows.map((r,y) => '<row r="'+(y+1)+'">' + r.map((c,x) => {
    const o = c && typeof c === 'object' ? c : {v:c}, ref = col(x)+(y+1), st = o.s ? ' s="'+o.s+'"' : '';
    return typeof o.v === 'number' ? '<c r="'+ref+'"'+st+'><v>'+o.v+'</v></c>'
      : '<c r="'+ref+'"'+st+' t="inlineStr"><is><t xml:space="preserve">'+xml(o.v ?? '')+'</t></is></c>';
  }).join('') + '</row>').join('');
  return '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>'
    + widths.map((w,i) => '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')
    + '</cols><sheetData>'+body+'</sheetData>' + (filterCols ? '<autoFilter ref="A1:'+col(filterCols[0]-1)+filterCols[1]+'"/>' : '') + '</worksheet>';
}
const serial = s => { const [y,m,d] = s.split('-').map(Number); return Math.round((Date.UTC(y,m-1,d) - Date.UTC(1899,11,30))/864e5); };
function buildXlsx(expenses, from, to, cats) {
  const name = id => (cats.find(c => c.id === id) || {name:'Other expenses'}).name;
  const list = inRange(expenses, from, to).sort((a,b) => a.date.localeCompare(b.date) || a.created - b.created);
  const head = a => a.map(v => ({v, s:1}));
  const rows = [head(['Date','Amount (PKR)','Category','Payment method','Description','Owner'])];
  list.forEach(e => rows.push([{v:serial(e.date),s:2},{v:e.amount,s:3},name(e.category),e.method,e.description||'',e.owner||'Myself']));
  const last = rows.length;
  rows.push([{v:'Total',s:1},{v:sum(list),s:4}]);
  const summary = [head(['Summary','PKR']), ['From',{v:serial(from),s:2}], ['To',{v:serial(to),s:2}], ['Transactions',list.length], ['Total spent',{v:sum(list),s:3}], [], head(['Category','Amount'])];
  cats.forEach(c => summary.push([c.name,{v:sum(list.filter(e => e.category === c.id)),s:3}]));
  summary.push([], head(['Payment method','Amount']));
  METHODS.forEach(m => summary.push([m,{v:sum(list.filter(e => e.method === m)),s:3}]));
  const ns = 'http://schemas.openxmlformats.org/', ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const rel = (id,type,target) => '<Relationship Id="'+id+'" Type="'+ns+'officeDocument/2006/relationships/'+type+'" Target="'+target+'"/>';
  const rels = r => '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="'+ns+'package/2006/relationships">'+r+'</Relationships>';
  const over = (p,t) => '<Override PartName="/xl/'+p+'" ContentType="'+ct+t+'+xml"/>';
  return zip([
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+over('workbook.xml','sheet.main')+over('worksheets/sheet1.xml','worksheet')+over('worksheets/sheet2.xml','worksheet')+over('styles.xml','styles')+'</Types>'],
    ['_rels/.rels', rels(rel('rId1','officeDocument','xl/workbook.xml'))],
    ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="'+ns+'spreadsheetml/2006/main" xmlns:r="'+ns+'officeDocument/2006/relationships"><sheets><sheet name="Expenses" sheetId="1" r:id="rId1"/><sheet name="Summary" sheetId="2" r:id="rId2"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', rels(rel('rId1','worksheet','worksheets/sheet1.xml')+rel('rId2','worksheet','worksheets/sheet2.xml')+rel('rId3','styles','styles.xml'))],
    ['xl/styles.xml','<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="'+ns+'spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd-mmm-yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="4" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ['xl/worksheets/sheet1.xml', sheetXml(rows,[14,16,30,18,44,12],[6,last])],
    ['xl/worksheets/sheet2.xml', sheetXml(summary,[30,18])]
  ]);
}

function reminderIcs(today) {
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Family Expense Manager//EN','BEGIN:VEVENT','UID:daily-expense-reminder@family-expense-manager',
    'DTSTAMP:'+today.replace(/-/g,'')+'T000000Z','DTSTART:'+today.replace(/-/g,'')+'T220000','DURATION:PT10M','RRULE:FREQ=DAILY',
    'SUMMARY:Record today\'s expenses','DESCRIPTION:Open Expenses and add anything you spent today.',
    'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Record today\'s expenses','TRIGGER:PT0S','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
const api = {migrate,CATS,METHODS,iso,fromIso,addDays,weekStart,monthEnd,prevMonth,validDate,sum,inRange,normalize,parseExpense,buildXlsx,reminderIcs};
if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(this);
