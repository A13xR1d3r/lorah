// The Lorah Family Trading Post. All editable content lives in content.json.
let dataP;
function load(){ if(!dataP) dataP = fetch('content.json', {cache:'no-cache'}).then(r => r.json()).catch(() => ({})); return dataP; }
async function rows(collection){
  const d = await load();
  return (d[collection] || []).map((x, i) => Object.assign({_id: collection + '-' + i}, x)).sort((a,b) => (a.sortOrder||0) - (b.sortOrder||0));
}
function img(u){
  if(!u) return '';
  if(typeof u === 'object') u = u.src || u.url || '';
  if(u.indexOf('wix:image://v1/') === 0){ return 'https://static.wixstatic.com/media/' + u.slice(15).split('/')[0].split('#')[0]; }
  return u;
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const money = n => '$' + (Number(n) % 1 ? Number(n).toFixed(2) : Number(n));
const UNIT = {lb: 'lb', oz: 'oz', gallon: 'gallon', 'half gallon': 'half gallon', quart: 'quart', pint: 'pint', dozen: 'dozen'};
const per = u => UNIT[u] ? '/' + UNIT[u] : '';
const isOut = it => it.outOfStock || it.stock === 0;

// ---------- header menu ----------
const top = $('.top');
const burger = $('#burger');
function menu(o){ top.classList.toggle('open', o); burger.setAttribute('aria-expanded', o); }
burger.onclick = e => { e.stopPropagation(); menu(!top.classList.contains('open')); };
document.addEventListener('click', e => { if(!top.contains(e.target)) menu(false); });
document.addEventListener('keydown', e => { if(e.key === 'Escape'){ menu(false); slipOpen(false); lb.classList.remove('on'); } });
$$('nav.main a').forEach(a => a.onclick = () => menu(false));

// ---------- order slip ----------
let order = [];
try{ order = JSON.parse(localStorage.getItem('lorahOrder') || '[]'); }catch(e){}
const slip = $('#slip');
function save(){ try{ localStorage.setItem('lorahOrder', JSON.stringify(order)); }catch(e){} paintSlip(); }
function slipOpen(o){ slip.classList.toggle('on', o); }
$('#ordbtn').onclick = () => slipOpen(!slip.classList.contains('on'));
function addItem(it){
  const f = order.find(o => o.id === it.id);
  if(f) f.qty++; else order.push({id: it.id, name: it.name, unit: it.unit, price: it.price, qty: 1});
  save(); slipOpen(true);
}
function paintSlip(){
  $('#bagN').textContent = order.reduce((a,o) => a + o.qty, 0);
  const total = order.reduce((a,o) => a + o.qty * (o.price || 0), 0);
  $('#slipRows').innerHTML = order.length ? order.map((o,i) =>
    '<div class="row"><span>' + esc(o.name) + ' <small>' + money(o.price) + per(o.unit) + '</small></span>' +
    '<button class="q" data-i="' + i + '" data-d="-1">-</button><b>' + o.qty + '</b><button class="q" data-i="' + i + '" data-d="1">+</button></div>').join('')
    : '<p class="muted">Nothing here yet. Add items from the store, hatchery or accessories.</p>';
  $('#slipTotal').innerHTML = order.length ? '<b style="font-size:1.1em">Estimated total ' + money(total) + '</b> (pounds are estimates; final weight at pickup)' : '';
}
slip.addEventListener('click', e => {
  const b = e.target.closest('button[data-i]'); if(!b) return;
  const o = order[+b.dataset.i]; o.qty += +b.dataset.d;
  if(o.qty <= 0) order.splice(+b.dataset.i, 1);
  save();
});
function slipText(){
  const pk = of && of.pday && of.pday.value ? '\nPreferred pickup: ' + of.pday.value + (of.ptime.value ? ', ' + of.ptime.value : '') : '';
  return 'Order for The Lorah Family Trading Post\n' + order.map(o => o.qty + ' x ' + o.name).join('\n') + pk;
}
$('#slipCopy').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(slipText()); $('#slipCopy').textContent = 'Copied'; };
// ---------- sending (Web3Forms: emails the farm; the key is public by design) ----------
async function sendForm(subject, fields){
  const key = window.FORM_KEY;
  if(!key) throw new Error('Online sending is not set up yet. Please call us.');
  const body = Object.assign({access_key: key, subject: subject, from_name: 'The Lorah Family Trading Post website'}, fields);
  const r = await fetch('https://api.web3forms.com/submit', {method: 'POST', headers: {'Content-Type': 'application/json', 'Accept': 'application/json'}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if(!r.ok || !j.success) throw new Error('That did not go through. Please try again or call us.');
}
const of = document.createElement('form');
of.id = 'orderForm'; of.hidden = true; of.className = 'f';
of.innerHTML = '<h3>Send your order</h3>' +
  '<label>Name<input name="name" required autocomplete="name"></label>' +
  '<label>Phone<input name="phone" required type="tel" autocomplete="tel"></label>' +
  '<label>Email (optional)<input name="email" type="email" autocomplete="email"></label>' +
  '<label>Preferred pickup day<select name="pday" required></select></label>' +
  '<label>Preferred pickup time<select name="ptime" required></select></label>' +
  '<label>Notes (optional)<textarea name="notes" rows="3"></textarea></label>' +
  '<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off" style="display:none">' +
  '<p><button type="submit">Send order</button> <button type="button" id="ofCancel">Back</button></p><p class="note" id="ofMsg" role="status"></p>';
slip.appendChild(of);
// ---------- pickup day and time choices ----------
const WEEK = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const toMin = t => { const m = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(String(t || '').trim()); if(!m) return null; return (+m[1] % 12 + (m[3].toLowerCase() === 'pm' ? 12 : 0)) * 60 + +m[2]; };
const fmtMin = n => ((Math.floor(n / 60) + 11) % 12 + 1) + ':' + String(n % 60).padStart(2, '0') + (n < 720 ? ' am' : ' pm');
function hoursFor(day){
  const h = (window.SITE && window.SITE.pickupHours) || {};
  if(!Object.keys(h).length) return 'any';
  const r = h[day]; if(!r || !r.open || r.open === 'Closed') return null;
  const a = toMin(r.open), b = toMin(r.close); return a == null || b == null || b <= a ? null : [a, b];
}
function fillDays(){
  const opts = [], d = new Date();
  for(let i = 0; i < 21 && opts.length < 14; i++){
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i), name = WEEK[day.getDay()], hr = hoursFor(name);
    if(!hr || (hr === 'any' && name === 'Sunday')) continue;
    if(i === 0 && Array.isArray(hr) && d.getHours() * 60 + d.getMinutes() > hr[1] - 30) continue;
    if(i === 0 && hr === 'any' && d.getHours() >= 17) continue;
    const label = (i === 0 ? 'Today, ' : i === 1 ? 'Tomorrow, ' : '') + day.toLocaleDateString('en-US', {weekday: 'long', month: 'short', day: 'numeric'});
    opts.push('<option value="' + esc(label) + '" data-day="' + name + '" data-today="' + (i === 0) + '">' + esc(label) + '</option>');
  }
  of.pday.innerHTML = '<option value="">Choose a day</option>' + opts.join('');
  fillTimes();
}
function fillTimes(){
  const o = of.pday.selectedOptions[0], day = o && o.dataset.day;
  if(!day){ of.ptime.innerHTML = '<option value="">Choose a day first</option>'; return; }
  const hr = hoursFor(day); let t = [];
  if(Array.isArray(hr)){
    const now = new Date(), start = o.dataset.today === 'true' ? Math.max(hr[0], Math.ceil((now.getHours() * 60 + now.getMinutes() + 30) / 30) * 30) : hr[0];
    for(let m = start; m <= hr[1] - 30; m += 30) t.push(fmtMin(m));
  } else t = ['Morning', 'Midday', 'Afternoon', 'Evening'];
  of.ptime.innerHTML = '<option value="">Choose a time</option>' + t.map(x => '<option>' + x + '</option>').join('');
}
of.pday.onchange = fillTimes;
$('#slipSend').onclick = () => { if(!order.length) return; fillDays(); of.hidden = false; of.name.focus(); };
$('#ofCancel').onclick = () => { of.hidden = true; };
of.onsubmit = async e => {
  e.preventDefault();
  if(of.botcheck.checked) return;
  const btn = of.querySelector('button[type=submit]'), msg = $('#ofMsg');
  btn.disabled = true; msg.textContent = 'Sending…';
  try{
    await sendForm('New order from ' + of.name.value, {name: of.name.value, phone: of.phone.value, email: of.email.value, pickup: of.pday.value + ', ' + of.ptime.value, order: slipText(), notes: of.notes.value});
    order = []; save(); of.reset(); of.hidden = true;
    $('#slipRows').innerHTML = '<p><b>Order sent. Thank you!</b> We will call or text to confirm your pickup time.</p>';
  }catch(err){ msg.textContent = err.message; }
  btn.disabled = false;
};
$('#slipClear').onclick = () => { order = []; save(); };
$('#slipClose').onclick = () => slipOpen(false);
paintSlip();

// ---------- settings, banner, page text, photo slots ----------
const lb = $('#lb');
lb.onclick = () => lb.classList.remove('on');
async function common(){
  const [settings, banner, text] = await Promise.all([rows('SiteSettings'), rows('HomeBanner'), rows('PageText')]);
  const s = settings[0];
  if(s){
    window.SITE_EMAIL = s.email;
    window.FORM_KEY = s.formKey || '';
    window.SITE = s;
    $$('[data-s]').forEach(el => { const v = s[el.dataset.s]; if(v) el.textContent = v; });
    $$('a[data-tel]').forEach(a => { if(s.phone){ a.href = 'tel:' + s.phone.replace(/[^0-9+]/g,''); a.textContent = s.phone; } });
    $$('a[data-mail]').forEach(a => { if(s.email){ a.href = 'mailto:' + s.email; a.textContent = s.email; a.closest('p').hidden = false; } });
  }
  const map = {}; text.forEach(t => map[t.key] = t.text);
  $$('[data-t]').forEach(el => { const v = map[el.dataset.t]; if(v) el.textContent = v; });
  $$('img[data-photo]').forEach(el => { const v = map['photo-' + el.dataset.photo]; if(v){ el.src = img(v); el.hidden = false; } });
  const b = banner[0];
  const has = b && ['heading','text','buttonText','dateText'].some(k => String(b[k] || '').trim());
  if(b && b.visible && has){
    const box = $('#banner');
    const link = /^(shop|contact|hatchery|accessories|index|about|gallery|standards)\.html$/.test(b.buttonLink || '') ? b.buttonLink : 'shop.html';
    box.innerHTML = '<div class="wrap ann"><div>' + (b.heading ? '<h2>' + esc(b.heading) + '</h2>' : '') + (b.text ? '<p>' + esc(b.text) + '</p>' : '') +
      (b.dateText ? '<small>' + esc(b.dateLabel ? b.dateLabel + ': ' : '') + esc(b.dateText) + '</small>' : '') + '</div>' +
      (b.buttonText ? '<a class="btn" href="' + link + '">' + esc(b.buttonText) + '</a>' : '') + '</div>';
    if(b.position === 'Bottom of screen'){ box.classList.add('bottom'); document.querySelector('footer').before(box); }
    box.hidden = false;
  }
  return {settings: s, banner: b};
}

// ---------- item lists ----------
function itemCard(it){
  const gone = isOut(it), ask = it.askUs;
  const label = gone ? 'Out of stock' : ask ? 'Ask us' : 'Add';
  return '<article class="card' + (gone ? ' gone' : '') + '">' +
    (it.photo ? '<img src="' + esc(img(it.photo)) + '" alt="' + esc(it.name) + '" loading="lazy">' : '') +
    '<span class="tag">' + esc(it.category || '') + (it.badge ? ' · ' + esc(it.badge) : '') + (it.lowStock && !gone ? ' · Low stock' : '') + (typeof it.stock === 'number' && it.stock > 0 ? ' · ' + it.stock + ' left' : '') + '</span>' +
    '<h3>' + esc(it.name) + '</h3><p class="muted">' + esc(it.description || '') + '</p>' +
    '<div class="price">' + money(it.price) + (per(it.unit) ? ' <small>' + per(it.unit) + '</small>' : '') + '</div>' +
    '<button data-id="' + esc(it._id) + '"' + (gone ? ' disabled' : '') + '>' + label + '</button></article>';
}
function menuRow(it){
  const gone = isOut(it), ask = it.askUs;
  return '<li class="' + (gone ? 'gone' : '') + '"><span><span class="nm">' + esc(it.name) + '</span><span class="ds">' + esc(it.description || '') +
    (it.lowStock && !gone ? ' · Low stock' : '') + (typeof it.stock === 'number' && it.stock > 0 ? ' · ' + it.stock + ' left' : '') + (it.badge ? ' · ' + esc(it.badge) : '') + '</span></span><span class="dots"></span>' +
    '<b>' + money(it.price) + per(it.unit) + '</b>' +
    '<button class="add" data-id="' + esc(it._id) + '"' + (gone ? ' disabled' : '') + '>' + (gone ? 'Out' : ask ? 'Ask us' : 'Add') + '</button></li>';
}
function wireAdd(el, items){
  el.addEventListener('click', e => {
    const b = e.target.closest('button[data-id]'); if(!b || b.disabled) return;
    const it = items.find(x => x._id === b.dataset.id); if(it) addItem({id: it._id, name: it.name, unit: it.unit, price: it.price});
  });
}
function groupBy(items, key){
  const out = {}; items.forEach(i => { (out[i[key] || 'Other'] = out[i[key] || 'Other'] || []).push(i); }); return out;
}

function fitHero(){
  const h = document.querySelector('.hero'); if(!h) return;
  h.style.minHeight = Math.max(420, innerHeight - (h.getBoundingClientRect().top + scrollY)) + 'px';
}
addEventListener('resize', fitHero);
async function page(){
  await common();
  fitHero();
  const kind = document.body.dataset.page;
  if(kind === 'home'){
    const items = (await rows('StoreItems')).filter(i => !i.outOfStock).slice(0, 4);
    const box = $('#featured');
    box.innerHTML = items.map(itemCard).join('');
    if(!items.length) box.closest('section').hidden = true;
    wireAdd(box, items);
    const batches = await rows('Batches');
    const hog = batches.find(b => /hog/i.test(b.title));
    if(hog && hog.dateText && $('#hogdate')) $('#hogdate').textContent = 'Next shares ready: ' + hog.dateText;
  }
  if(kind === 'store'){
    const [items, batches] = await Promise.all([rows('StoreItems'), rows('Batches')]);
    const showSB = !(window.SITE && window.SITE.storeBannerVisible === false);
    $('#batches').innerHTML = !showSB ? '' : batches.filter(b => b.section === 'store').map(b =>
      '<li><b>' + esc(b.title) + '</b> · ' + esc(b.dateText || '') + (b.note ? ' <span class="muted">' + esc(b.note) + '</span>' : '') + '</li>').join('');
    const groups = groupBy(items, 'category'); const names = Object.keys(groups);
    const tabs = $('#tabs'), list = $('#menu');
    function show(n){
      $$('button', tabs).forEach(b => b.setAttribute('aria-pressed', b.dataset.n === n));
      list.innerHTML = groups[n].map(menuRow).join('');
    }
    tabs.innerHTML = names.map(n => '<button data-n="' + esc(n) + '" aria-pressed="false">' + esc(n) + '</button>').join('');
    tabs.onclick = e => { const b = e.target.closest('button'); if(b) show(b.dataset.n); };
    wireAdd(list, items);
    if(names.length) show(names[0]); else list.innerHTML = '<li class="muted">Nothing listed right now. Call us to ask what we have.</li>';
  }
  if(kind === 'hatchery' || kind === 'accessories'){
    const coll = kind === 'hatchery' ? 'Hatchery' : 'Accessories';
    const [items, cats, batches] = await Promise.all([rows(coll), rows('Categories'), rows('Batches')]);
    const groups = groupBy(items, 'category');
    const set = (window.SITE && window.SITE.accessorySections) || [];
    const order2 = kind === 'hatchery' ? cats.filter(c => c.section === 'hatchery').map(c => c.name).concat(Object.keys(groups))
      : set.concat(Object.keys(groups));
    const dates = {}; batches.filter(b => b.section === 'hatchery').forEach(b => dates[b.title] = b.dateText);
    const box = $('#groups');
    box.innerHTML = Array.from(new Set(order2)).filter(n => groups[n]).map(n => {
      const c = cats.find(x => x.name === n) || {};
      return '<section class="band-in"><h2 class="cat">' + esc(n) + '</h2>' +
        (dates[n] ? '<p class="pill">Next hatch: ' + esc(dates[n]) + '</p>' : '') +
        (c.note ? '<p>' + esc(c.note) + '</p>' : '') +
        (c.photo ? '<img class="photo" style="max-height:320px" src="' + esc(img(c.photo)) + '" alt="' + esc(n) + '" loading="lazy">' : '') +
        '<div class="grid">' + groups[n].map(itemCard).join('') + '</div></section>';
    }).join('') || '<p class="muted">Nothing listed right now. Call us to ask what we have.</p>';
    wireAdd(box, items);
  }
  if(kind === 'gallery'){
    const items = (await rows('Gallery')).filter(g => g.photo), box = $('#gal');
    box.innerHTML = items.map(g => '<figure><img src="' + esc(img(g.photo)) + '" alt="' + esc(g.caption || 'Photo from the farm') + '" loading="lazy">' + (g.caption ? '<figcaption>' + esc(g.caption) + '</figcaption>' : '') + '</figure>').join('') || '<p class="muted">Photos are on the way.</p>';
    box.onclick = e => { const i = e.target.closest('img'); if(i){ $('img', lb).src = i.src; lb.classList.add('on'); } };
  }
  if(kind === 'contact'){
    const cf = $('#cf');
    cf.onsubmit = async e => {
      e.preventDefault();
      if(cf.botcheck && cf.botcheck.checked) return;
      const btn = cf.querySelector('button[type=submit]'), msg = $('#cfMsg');
      btn.disabled = true; msg.textContent = 'Sending…';
      try{
        await sendForm('Message from ' + cf.nm.value, {name: cf.nm.value, phone: cf.ph.value, email: cf.em.value, message: cf.msg.value});
        cf.reset(); msg.textContent = 'Message sent. Thank you!';
      }catch(err){ msg.textContent = err.message; }
      btn.disabled = false;
    };
  }
}
page();
