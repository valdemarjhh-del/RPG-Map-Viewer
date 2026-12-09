// Paste your Google OAuth client ID here to enable sync (see README).
const CLIENT_ID = '';

const $ = id => document.getElementById(id);
const v = $('v'), map = $('map'), layer = $('pts'), o = $('o'), z = $('z');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const FONTS = ['MedievalSharp', 'UnifrakturMaguntia', 'Uncial Antiqua', 'Pirata One', 'Cinzel', 'IM Fell English', 'Caveat', 'Dancing Script', 'Indie Flower', 'Shadows Into Light', 'Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Courier New'];
const loaded = new Set();
const loadFonts = () => (S.fonts || []).forEach(f => {
  if (loaded.has(f.src)) return; loaded.add(f.src);
  new FontFace(f.name, `url(${f.src})`).load().then(x => document.fonts.add(x)).catch(() => alert(`Could not load the font “${f.name}”.`));
});
let S = { map: '', bw: false, dark: false, types: [], fonts: [], points: [], updated: 0, synced: 0 };
let cam = { x: 0, y: 0, s: 1 }, open = null, db, token = '', timer, busy = false;

/* storage */
const store = (mode, fn) => new Promise((ok, no) => {
  const t = db.transaction('s', mode), r = fn(t.objectStore('s'));
  t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error);
});
const persist = () => store('readwrite', s => s.put(S, 'state')).catch(() => alert('Could not save. Device storage may be full.'));
function save() {
  S.updated = Date.now(); persist(); render();
  clearTimeout(timer); if (token) timer = setTimeout(sync, 3000);
}

/* drawing */
function render() {
  document.body.classList.toggle('dark', S.dark);
  if (map.getAttribute('src') !== S.map) { map.src = S.map; map.hidden = !S.map; }
  map.className = S.bw ? 'bw' : '';
  layer.textContent = ''; loadFonts();
  for (const p of S.points) {
    const d = document.createElement('div'), n = document.createElement('span');
    d.className = 'pt'; d.dataset.id = p.id;
    const t = S.types.find(t => t.name === p.type);
    if (t?.src) { const im = new Image(); im.src = t.src; im.draggable = false; d.classList.add('pic'); d.append(im); }
    else if (t?.symbol) { d.classList.add('sym'); d.append(t.symbol); }
    else d.style.background = t?.color || '#e5484d';
    n.textContent = p.name; if (p.font) n.style.fontFamily = `"${p.font}"`; d.append(n); layer.append(d);
  }
  place();
}
function place() {
  map.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.s})`;
  [...layer.children].forEach(d => {
    const p = S.points.find(p => p.id === d.dataset.id);
    d.style.left = cam.x + p.x * cam.s + 'px'; d.style.top = cam.y + p.y * cam.s + 'px';
  });
}
function fit() {
  if (!map.naturalWidth) return;
  cam.s = Math.min(innerWidth / map.naturalWidth, innerHeight / map.naturalHeight);
  cam.x = (innerWidth - map.naturalWidth * cam.s) / 2; cam.y = (innerHeight - map.naturalHeight * cam.s) / 2;
  place();
}
map.onload = fit;
function zoom(f, x, y) {
  const s = Math.min(40, Math.max(.02, cam.s * f)), k = s / cam.s;
  cam = { s, x: x - (x - cam.x) * k, y: y - (y - cam.y) * k }; place();
}

/* menus */
function closeMenus(level = 0) { document.querySelectorAll('.menu').forEach(m => m.dataset.l >= level && m.remove()); }
function menu(x, y, list, level = 0, leftX) {
  closeMenus(level);
  const m = document.createElement('div'); m.className = 'menu glass'; m.dataset.l = level;
  for (const [label, fn, sub, alt] of list) {
    const b = document.createElement('button'); b.textContent = label + (sub ? '  ›' : '');
    const openSub = () => { const r = b.getBoundingClientRect(); menu(r.right + 4, r.top, sub, level + 1, r.left - 4); };
    b.onpointerenter = e => { if (e.pointerType === 'mouse') sub ? openSub() : closeMenus(level + 1); };
    if (alt) context(b, alt, 1000);
    b.onclick = () => { if (b.held) return; if (sub) return openSub(); closeMenus(); fn(); };
    m.append(b);
  }
  document.body.append(m);
  if (leftX !== undefined && x + m.offsetWidth > innerWidth - 8) x = leftX - m.offsetWidth;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
}
addEventListener('pointerdown', e => { if (!e.target.closest('.menu')) closeMenus(); }, true);
const themeItem = () => [`Switch to ${S.dark ? 'light' : 'dark'} mode`, () => { S.dark = !S.dark; save(); }];
const bwItem = t => [t.bw ? 'Unmark black/white' : 'Mark as black/white', () => { t.bw = !t.bw; save(); redraw(); }];

function mapMenu(x, y) {
  const at = { x: (x - cam.x) / cam.s, y: (y - cam.y) / cam.s };
  const add = type => () => pointForm({ name: '' }, (name, font) => { S.points.push({ id: uid(), ...at, name, font, type, items: [] }); save(); });
  const newType = () => typeForm(t => { S.types.push(t); save(); add(t.name)(); });
  const remove = t => (mx, my) => menu(mx, my, [['Delete point type', () => {
    if (confirm(`Delete “${t.name}”? Points using it stay, shown as a plain dot.`)) { S.types.splice(S.types.indexOf(t), 1); save(); }
  }]], 2);
  menu(x, y, [
    ...(S.map ? [['Add new point', null, [...S.types.map(t => [t.name, add(t.name), null, remove(t)]), ['Add point type', newType]]], bwItem(S)] : []),
    themeItem()
  ]);
}
const addItems = p => [
  ['Add note', () => { const i = { id: uid(), kind: 'note', text: '' }; p.items.push(i); save(); gallery(p); view(i, true); }],
  ['Add image', () => pick('image/*', async f => {
    p.items.push({ id: uid(), kind: 'img', src: await read(f), text: prompt('Caption or #tag (optional)') || '', bw: false });
    save(); gallery(p);
  })]
];
function pointMenu(x, y, p) {
  menu(x, y, [...addItems(p),
    ['Edit point', () => pointForm(p, (name, font) => { Object.assign(p, { name, font }); save(); })],
    ['Delete point', () => { if (confirm('Delete this point and its notes and images?')) { S.points.splice(S.points.indexOf(p), 1); save(); } }],
    themeItem()]);
}

/* right-click on PC, press and hold on touch */
function context(el, fn, delay = 500) {
  let t, start;
  el.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); if (e.pointerType !== 'touch' && !matchMedia('(pointer:coarse)').matches) fn(e.clientX, e.clientY); };
  el.addEventListener('pointerdown', e => {
    el.held = false; if (e.pointerType === 'mouse') return;
    e.stopPropagation(); start = e;
    t = setTimeout(() => { el.held = true; fn(e.clientX, e.clientY); }, delay);
  });
  el.addEventListener('pointermove', e => { if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 8) clearTimeout(t); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => clearTimeout(t));
}

/* forms */
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
function dialog(title, fields, done) {
  const wrap = el('div', { className: 'ov dlg' });
  const form = el('form', { className: 'glass' }, el('b', {}, title), ...fields,
    el('div', {}, el('button', { type: 'button', textContent: 'Cancel', onclick: () => wrap.remove() }), el('button', { textContent: 'Save' })));
  form.onsubmit = e => { e.preventDefault(); if (done() !== false) wrap.remove(); };
  wrap.append(form); document.body.append(wrap); form.querySelector('input').focus();
}
function pointForm(p, done) {
  const name = el('input', { value: p.name, placeholder: 'Point name (#tags link to it)' });
  const font = el('select');
  const fill = chosen => {
    font.textContent = '';
    for (const f of ['', ...FONTS, ...(S.fonts || []).map(f => f.name)])
      font.append(new Option(f || 'Default font', f));
    font.value = chosen; font.onchange();
  };
  font.onchange = () => name.style.fontFamily = font.value ? `"${font.value}"` : '';
  fill(p.font || '');
  const more = el('button', { type: 'button', textContent: 'Import font', onclick: () => pick('.ttf,.otf,.woff,.woff2', async f => {
    const n = f.name.replace(/\.\w+$/, '').replace(/["\\]/g, '');
    S.fonts = [...(S.fonts || []).filter(x => x.name !== n), { name: n, src: await read(f) }];
    save(); fill(n);
  }) });
  dialog(p.id ? 'Edit point' : 'New point', [name, el('label', {}, 'Font', font), more], () => done(name.value, font.value));
}
function typeForm(done) {
  let src = '';
  const name = el('input', { placeholder: 'Point type name', required: true });
  const kind = el('select', {}, new Option('Text symbol', 'text'), new Option('Image', 'img'));
  const symbol = el('input', { placeholder: 'Symbol, e.g. ⚔ ★ 🏰', maxLength: 4 });
  const choose = el('button', { type: 'button', textContent: 'Choose image', hidden: true, onclick: () => pick('image/*', async f => {
    const im = new Image(); im.src = await read(f); await im.decode();
    const k = Math.min(1, 128 / Math.max(im.width, im.height));
    const c = el('canvas', { width: Math.round(im.width * k) || 128, height: Math.round(im.height * k) || 128 });
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    src = c.toDataURL(); choose.textContent = 'Image chosen (change)';
  }) });
  kind.onchange = () => { symbol.hidden = kind.value === 'img'; choose.hidden = !symbol.hidden; };
  dialog('New point type', [name, el('label', {}, 'Appearance', kind), symbol, choose], () => {
    const t = { name: name.value.trim() };
    if (kind.value === 'img') t.src = src; else t.symbol = symbol.value.trim();
    if (!t.name || !(t.src || t.symbol)) { alert('Add a name and a symbol or image.'); return false; }
    if (S.types.some(x => x.name === t.name)) { alert('A point type with that name already exists.'); return false; }
    setTimeout(() => done(t));
  });
}

/* gallery and large view */
function body(i, big) {
  const c = document.createElement('div'); c.className = 'card';
  if (i.kind === 'img') {
    const im = new Image(); im.src = i.src; im.draggable = false; if (i.bw) im.className = 'bw'; c.append(im);
    if (!big || !i.text) return c;
    c.style.setProperty('--cap', '64px');
  }
  const t = document.createElement('div'); t.className = 't';
  for (const part of i.text.split(/(#[\p{L}\p{N}_-]+)/u)) {
    if (part[0] === '#' && part.length > 1) {
      const a = document.createElement('a'); a.textContent = part;
      a.onclick = e => { e.stopPropagation(); follow(part.toLowerCase(), i, e.clientX, e.clientY); };
      t.append(a);
    } else t.append(part);
  }
  c.append(t); return c;
}
const itemMenu = (p, i) => (x, y) => menu(x, y, [
  ...(i.kind === 'img' ? [bwItem(i)] : []),
  [i.kind === 'img' ? 'Edit caption' : 'Edit text', () => {
    if (i.kind === 'note') return view(i, true);
    const t = prompt('Caption or #tag', i.text); if (t !== null) { i.text = t; save(); redraw(); }
  }],
  ['Delete', () => { if (confirm('Delete this?')) { p.items.splice(p.items.indexOf(i), 1); save(); z.hidden = true; gallery(p); } }],
  themeItem()
]);
const owner = i => S.points.find(p => p.items.includes(i));
function gallery(p) {
  open = { p }; o.textContent = ''; o.hidden = false;
  for (const i of p.items) {
    const c = body(i); context(c, itemMenu(p, i));
    c.onclick = () => { if (!c.held) view(i); };
    o.append(c);
  }
  if (!p.items.length) o.textContent = matchMedia('(pointer:coarse)').matches ? 'Press and hold to add a note or image' : 'Right-click to add a note or image';
  o.style.color = '#fff';
}
function view(i, edit) {
  open.i = i; z.textContent = ''; z.hidden = false;
  const c = body(i, true);
  if (edit) {
    const a = document.createElement('textarea'); a.value = i.text; a.placeholder = 'Write a note. Use #tags to link.';
    a.oninput = () => { i.text = a.value; save(); };
    c.textContent = ''; c.append(a); setTimeout(() => a.focus());
  } else context(c, itemMenu(owner(i), i));
  const f = document.createElement('button'); f.id = 'full'; f.className = 'glass'; f.textContent = '⤢'; f.ariaLabel = 'Toggle full screen';
  f.onclick = () => c.classList.toggle('full');
  c.append(f); z.append(c);
}
function redraw() { if (o.hidden) return; const { p, i } = open; const big = !z.hidden; gallery(p); if (big) view(i); }
function closeTop() {
  closeMenus();
  const d = document.querySelector('.dlg'); if (d) return d.remove();
  if (!z.hidden) { z.hidden = true; gallery(open.p); } else o.hidden = true;
}
z.onclick = e => { if (e.target === z) closeTop(); };
o.onclick = e => { if (e.target === o && !o.held) closeTop(); };
context(o, (x, y) => menu(x, y, [...addItems(open.p), themeItem()]));
addEventListener('keydown', e => { if (e.key === 'Escape') closeTop(); });

function follow(tag, from, x, y) {
  const has = s => (s.toLowerCase().match(/#[\p{L}\p{N}_-]+/gu) || []).includes(tag);
  const hits = [];
  for (const p of S.points) {
    if (has(p.name)) hits.push(['Point: ' + p.name, () => {
      o.hidden = z.hidden = true;
      cam.x = innerWidth / 2 - p.x * cam.s; cam.y = innerHeight / 2 - p.y * cam.s; place();
      const d = layer.querySelector(`[data-id="${CSS.escape(p.id)}"]`); d.classList.add('hot'); setTimeout(() => d.classList.remove('hot'), 2000);
    }]);
    for (const i of p.items) if (i !== from && has(i.text))
      hits.push([`${i.kind === 'img' ? 'Image' : 'Note'} in ${p.name || 'point'}`, () => { gallery(p); view(i); }]);
  }
  if (hits.length === 1) hits[0][1]();
  else menu(x, y, hits.length ? hits : [['Nothing else uses ' + tag, () => {}]]);
}

/* pan, pinch, move points */
const fingers = new Map();
let g = null, hold;
v.onpointerdown = e => {
  if (e.button) return;
  v.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); clearTimeout(hold);
  if (fingers.size > 1) { g = { pinch: true }; return; }
  const d = e.target.closest('.pt'), p = d && S.points.find(p => p.id === d.dataset.id);
  const touch = e.pointerType !== 'mouse';
  g = { x: e.clientX, y: e.clientY, p, touch };
  if (touch) hold = setTimeout(() => {
    navigator.vibrate?.(30);
    if (p) g.armed = true; else { g.done = true; mapMenu(g.x, g.y); }
  }, p ? 1000 : 500);
};
v.onpointermove = e => {
  const old = fingers.get(e.pointerId); if (!old) return;
  if (fingers.size > 1) {
    const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
    const dist = a => Math.hypot(a.clientX - other.clientX, a.clientY - other.clientY);
    cam.x += (e.clientX - old.clientX) / 2; cam.y += (e.clientY - old.clientY) / 2;
    fingers.set(e.pointerId, e);
    zoom(dist(e) / (dist(old) || 1), (e.clientX + other.clientX) / 2, (e.clientY + other.clientY) / 2);
    return;
  }
  fingers.set(e.pointerId, e);
  if (g.done || g.pinch) return;
  if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 7) return;
  clearTimeout(hold);
  const dx = e.clientX - (g.moved ? old.clientX : g.x), dy = e.clientY - (g.moved ? old.clientY : g.y);
  g.moved = true;
  if (g.p && (!g.touch || g.armed)) { g.p.x += dx / cam.s; g.p.y += dy / cam.s; g.dragged = true; }
  else { cam.x += dx; cam.y += dy; }
  place();
};
v.onpointerup = v.onpointercancel = e => {
  clearTimeout(hold); fingers.delete(e.pointerId);
  if (!g) return;
  if (fingers.size) return;
  if (g.dragged) save();
  else if (e.type === 'pointerup' && !g.moved && !g.done && !g.pinch && g.p) {
    if (g.armed) pointMenu(g.x, g.y, g.p);
    else setTimeout(() => gallery(g0.p));
  }
  const g0 = g; g = null;
};
v.oncontextmenu = e => {
  e.preventDefault(); if (matchMedia('(pointer:coarse)').matches) return;
  const d = e.target.closest('.pt');
  d ? pointMenu(e.clientX, e.clientY, S.points.find(p => p.id === d.dataset.id)) : mapMenu(e.clientX, e.clientY);
};
v.addEventListener('wheel', e => {
  e.preventDefault();
  zoom(Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY);
}, { passive: false });

/* files */
function pick(accept, fn) {
  const i = $('pick'); i.accept = accept; i.value = '';
  i.onchange = () => i.files[0] && fn(i.files[0]); i.click();
}
const read = f => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
const valid = d => d && Array.isArray(d.points) && Array.isArray(d.types);
$('file').onclick = () => menu(12, $('file').getBoundingClientRect().bottom + 6, [
  ['Open map', () => pick('image/*', async f => {
    S.map = await read(f); S.bw = false;
    if (S.points.length && confirm('Remove the old points too? Cancel keeps them.')) S.points = [];
    save();
  })],
  ['Export map file', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
    a.download = 'my-map.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }],
  ['Open map file', () => pick('.json,application/json', async f => {
    let d; try { d = JSON.parse(await f.text()); } catch {}
    if (!valid(d)) return alert('That is not a map file exported from this app.');
    if (S.map && !confirm('Replace the current map with this file?')) return;
    S = { ...d, synced: S.synced }; save();
  })],
  [token ? 'Sync now' : 'Sync with Google', signIn]
]);

/* Google Drive sync, stored in the app's hidden folder */
function signIn() {
  if (token) return sync();
  if (!CLIENT_ID) return alert('Add your Google client ID at the top of app.js first (see README).');
  if (!window.google) return alert('Google sign-in is not loaded. Check your connection.');
  google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive.appdata',
    callback: r => { if (r.access_token) { token = r.access_token; sync(); } }
  }).requestAccessToken();
}
async function api(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + token } });
  if (r.status === 401) token = '';
  if (!r.ok) throw new Error(r.status);
  return r;
}
async function sync() {
  if (busy || !token) return; busy = true;
  const D = 'https://www.googleapis.com/drive/v3/files', U = 'https://www.googleapis.com/upload/drive/v3/files';
  try {
    const { files } = await (await api(D + "?spaces=appDataFolder&q=name%3D'map.json'&fields=files(id)")).json();
    let id = files[0]?.id;
    const remote = id ? await (await api(`${D}/${id}?alt=media`)).json() : null;
    const newer = valid(remote) && remote.updated !== S.synced;
    if (newer && (S.updated === S.synced || confirm('This device and Google Drive both changed.\nOK: use the Drive copy. Cancel: keep this device’s copy.'))) {
      S = { ...remote, synced: remote.updated }; o.hidden = z.hidden = true; persist(); render();
    } else if (S.updated && (!id || S.updated !== S.synced)) {
      const t = S.updated, data = JSON.stringify(S);
      const start = await api(`${U}${id ? '/' + id : ''}?uploadType=resumable`, {
        method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? {} : { name: 'map.json', parents: ['appDataFolder'] })
      });
      await api(start.headers.get('Location'), { method: 'PUT', body: data });
      S.synced = t; persist();
    }
  } catch (e) { alert(`Sync failed (${e.message}). Open File and sync again.`); }
  busy = false;
}
addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

const req = indexedDB.open('mapapp');
req.onupgradeneeded = () => req.result.createObjectStore('s');
req.onsuccess = async () => { db = req.result; S = await store('readonly', s => s.get('state')) || S;
  S.types = S.types.filter(t => !(t.name === 'Place' && t.color && !S.points.some(p => p.type === 'Place')));
  render(); };
navigator.serviceWorker?.register('sw.js');
