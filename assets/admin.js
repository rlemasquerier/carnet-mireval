import { loadDone } from './status.js?v=3';
import { esc, weekRange, profileSvg, addDays, parseDate } from './common.js?v=3';

const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'carnet:admin:token';
const REPO_KEY = 'carnet:admin:repo';

let plan = null;
let sha = null; // sha de plan.json sur GitHub (null = mode hors ligne)
let sel = { type: 'goal' };
let dirty = false;
let done = {};

// ---------- GitHub ----------
function guessRepo() {
  const saved = localStorage.getItem(REPO_KEY);
  if (saved) return saved;
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  const seg = location.pathname.split('/').filter(Boolean)[0];
  return m && seg && !seg.endsWith('.html') ? `${m[1]}/${seg}` : '';
}

function b64ToUtf8(b64) {
  const bin = atob(b64.replace(/\n/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function utf8ToB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function gh(path, opts = {}) {
  const res = await fetch(`https://api.github.com/repos/${$('repo').value.trim()}/${path}`, {
    ...opts,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${$('token').value.trim()}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${body.message || res.statusText}`);
  return body;
}

async function loadRemote() {
  const branch = $('branch').value.trim() || 'main';
  const f = await gh(`contents/plan.json?ref=${encodeURIComponent(branch)}`);
  sha = f.sha;
  plan = JSON.parse(b64ToUtf8(f.content));
}

async function saveRemote() {
  const branch = $('branch').value.trim() || 'main';
  plan.updatedAt = new Date().toISOString().slice(0, 10);
  const body = {
    message: `Mise à jour du plan (${plan.updatedAt})`,
    content: utf8ToB64(JSON.stringify(plan, null, 1) + '\n'),
    sha,
    branch,
  };
  const r = await gh('contents/plan.json', { method: 'PUT', body: JSON.stringify(body) });
  sha = r.content.sha;
}

// ---------- état ----------
function markDirty() {
  dirty = true;
  $('savebar').classList.add('has-changes');
  $('dirty').textContent = 'Modifications non publiées';
}
function markClean(msg) {
  dirty = false;
  $('savebar').classList.remove('has-changes');
  $('dirty').textContent = msg || 'Aucune modification';
}
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

function newId() { return 's' + Math.random().toString(36).slice(2, 9); }
function renumber() { plan.weeks.forEach((w, i) => { w.number = i + 1; }); }

// ---------- rendu ----------
function renderTree() {
  const t = $('tree');
  t.innerHTML = `
    <button class="item ${sel.type === 'goal' ? 'sel' : ''}" data-sel="goal">🎯 Objectif</button>
    ${plan.weeks.map((w, wi) => `
      <h4><span>S${wi + 1} · ${esc(weekRange(w))}</span></h4>
      <button class="item ${sel.type === 'week' && sel.w === wi ? 'sel' : ''}" data-sel="week" data-w="${wi}">Réglages de la semaine</button>
      ${w.sessions.map((s, si) => `<button class="item ${sel.type === 'session' && sel.w === wi && sel.s === si ? 'sel' : ''}" data-sel="session" data-w="${wi}" data-s="${si}">${done[s.id] ? '✓ ' : ''}${si + 1}. ${esc(s.title)}</button>`).join('')}
    `).join('')}
    <h4></h4>
    <button class="btn small" id="add-week">+ Ajouter une semaine</button>`;
}

function field(label, path, value, type = 'text') {
  if (type === 'textarea') return `<label>${label}<textarea data-path="${path}">${esc(value)}</textarea></label>`;
  if (type === 'checkbox') return `<label class="inline"><input type="checkbox" data-path="${path}" ${value ? 'checked' : ''}> ${label}</label>`;
  return `<label>${label}<input type="${type}" data-path="${path}" value="${esc(value)}"></label>`;
}

function renderPane() {
  const p = $('pane');
  if (sel.type === 'goal') {
    const g = plan.goal;
    p.innerHTML = `
      <h2>Objectif</h2>
      <div class="card">
        ${field('Nom', 'goal.name', g.name)}
        <div class="row">${field('Date', 'goal.date', g.date, 'date')}${field('Objectif de temps', 'goal.targetTime', g.targetTime)}</div>
        <div class="row">${field('Distance (km)', 'goal.distanceKm', g.distanceKm, 'number')}${field('Dénivelé (m)', 'goal.elevationM', g.elevationM, 'number')}</div>
      </div>`;
    return;
  }
  if (sel.type === 'week') {
    const w = plan.weeks[sel.w];
    p.innerHTML = `
      <h2>Semaine ${sel.w + 1}</h2>
      <div class="card">
        ${field('Lundi de la semaine', `weeks.${sel.w}.start`, w.start, 'date')}
        <div class="row">
          <button class="btn" data-act="add-session">+ Ajouter une séance</button>
          <button class="btn danger" data-act="del-week">Supprimer la semaine</button>
        </div>
      </div>`;
    return;
  }
  const w = plan.weeks[sel.w];
  const s = w.sessions[sel.s];
  const base = `weeks.${sel.w}.sessions.${sel.s}`;
  p.innerHTML = `
    <h2>${esc(s.title)}</h2>
    <div class="card">
      ${field('Titre', `${base}.title`, s.title)}
      <div class="row">${field('Durée affichée', `${base}.duration`, s.duration)}${field('Dénivelé', `${base}.elevation`, s.elevation || '')}</div>
      ${field('Séance clé', `${base}.key`, s.key, 'checkbox')}
      ${field('Description', `${base}.description`, s.description || '', 'textarea')}
    </div>
    <div class="preview" id="preview">${profileSvg(s, { height: 60 })}</div>
    ${(s.blocks || []).map((b, bi) => `
      <div class="card block-ed">
        <div class="head">
          ${field('Bloc', `${base}.blocks.${bi}.label`, b.label || '')}
          ${field('Répétitions', `${base}.blocks.${bi}.repeat`, b.repeat || 1, 'number')}
          <div class="tools">
            <button class="btn small" data-act="block-up" data-b="${bi}" title="Monter">↑</button>
            <button class="btn small" data-act="block-down" data-b="${bi}" title="Descendre">↓</button>
            <button class="btn small danger" data-act="block-del" data-b="${bi}" title="Supprimer le bloc">✕</button>
          </div>
        </div>
        ${b.steps.map((st, sti) => `
          <div class="step-ed">
            <input data-path="${base}.blocks.${bi}.steps.${sti}.name" value="${esc(st.name)}" placeholder="Nom (ex. Seuil 60)">
            <input data-path="${base}.blocks.${bi}.steps.${sti}.detail" value="${esc(st.detail)}" placeholder="ex. 5 min à un rythme soutenu">
            <button class="btn small danger" data-act="step-del" data-b="${bi}" data-st="${sti}" title="Supprimer l'étape">✕</button>
          </div>`).join('')}
        <div><button class="btn small" data-act="step-add" data-b="${bi}">+ Étape</button></div>
      </div>`).join('')}
    <div class="row">
      <button class="btn" data-act="block-add">+ Bloc</button>
      <button class="btn" data-act="session-up">Monter la séance</button>
      <button class="btn" data-act="session-down">Descendre la séance</button>
      <button class="btn danger" data-act="session-del">Supprimer la séance</button>
    </div>
    <p style="color:var(--muted);font-size:13px;margin:0">Astuce : l'intensité (couleurs du profil) est déduite des mots « facile », « détente », « modéré », « soutenu », « intensité cible », « très élevée », « maximale ». La durée vient de « 15 min », « 2:30 min », « 45 sec » ou « 1h10 ».</p>`;
}

function render() {
  renderTree();
  renderPane();
}

function setPath(path, value) {
  const keys = path.split('.');
  let o = plan;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys.at(-1)] = value;
}

function act(name, el) {
  const w = plan.weeks[sel.w];
  const s = w?.sessions[sel.s];
  const bi = Number(el.dataset.b);
  const swap = (arr, i, j) => { if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
  switch (name) {
    case 'add-session':
      w.sessions.push({ id: newId(), title: 'Nouvelle séance', key: false, duration: '45 min', elevation: '', description: '', blocks: [{ label: '', repeat: 1, steps: [{ name: 'Endurance Fondamentale', detail: '45 min à un rythme facile' }] }] });
      sel = { type: 'session', w: sel.w, s: w.sessions.length - 1 };
      break;
    case 'del-week':
      if (!confirm(`Supprimer la semaine ${sel.w + 1} et ses séances ?`)) return;
      plan.weeks.splice(sel.w, 1); renumber(); sel = { type: 'goal' };
      break;
    case 'block-add': (s.blocks ||= []).push({ label: '', repeat: 1, steps: [{ name: '', detail: '' }] }); break;
    case 'block-del': if (!confirm('Supprimer ce bloc ?')) return; s.blocks.splice(bi, 1); break;
    case 'block-up': if (!swap(s.blocks, bi, bi - 1)) return; break;
    case 'block-down': if (!swap(s.blocks, bi, bi + 1)) return; break;
    case 'step-add': s.blocks[bi].steps.push({ name: '', detail: '' }); break;
    case 'step-del': s.blocks[bi].steps.splice(Number(el.dataset.st), 1); break;
    case 'session-up': if (!swap(w.sessions, sel.s, sel.s - 1)) return; sel.s--; break;
    case 'session-down': if (!swap(w.sessions, sel.s, sel.s + 1)) return; sel.s++; break;
    case 'session-del':
      if (!confirm(`Supprimer « ${s.title} » ?`)) return;
      w.sessions.splice(sel.s, 1); sel = { type: 'week', w: sel.w };
      break;
    default: return;
  }
  markDirty();
  render();
}

function bindEditor() {
  $('tree').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sel]');
    if (b) {
      sel = { type: b.dataset.sel, w: Number(b.dataset.w), s: Number(b.dataset.s) };
      render();
      return;
    }
    if (e.target.id === 'add-week') {
      const last = plan.weeks.at(-1);
      const start = last ? addDays(parseDate(last.start), 7) : new Date();
      const iso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
      plan.weeks.push({ number: plan.weeks.length + 1, start: iso, sessions: [] });
      sel = { type: 'week', w: plan.weeks.length - 1 };
      markDirty();
      render();
    }
  });
  $('pane').addEventListener('input', (e) => {
    const path = e.target.dataset.path;
    if (!path) return;
    let v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (e.target.type === 'number') v = v === '' ? '' : Number(v);
    setPath(path, v);
    markDirty();
    if (sel.type === 'session') {
      const s = plan.weeks[sel.w].sessions[sel.s];
      $('preview').innerHTML = profileSvg(s, { height: 60 });
      if (path.endsWith('.title')) { $('pane').querySelector('h2').textContent = s.title; renderTree(); }
    }
    if (path.endsWith('.start')) renderTree();
  });
  $('pane').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b) act(b.dataset.act, b);
  });
  $('export').onclick = () => {
    const blob = new Blob([JSON.stringify(plan, null, 1) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'plan.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $('save').onclick = async () => {
    if (!sha) { alert('Mode hors ligne : utilise « Exporter JSON » puis remplace plan.json dans le dépôt.'); return; }
    $('save').disabled = true;
    $('dirty').textContent = 'Publication…';
    try {
      await saveRemote();
      markClean('Publié ✓ (le site se met à jour en ~1 min)');
    } catch (err) {
      $('dirty').textContent = `Échec : ${err.message}`;
      if (String(err.message).startsWith('409')) $('dirty').textContent += ' — le fichier a changé ailleurs, recharge la page.';
    } finally {
      $('save').disabled = false;
    }
  };
}

function startEditor(statusText) {
  $('connect').hidden = true;
  $('editor').hidden = false;
  $('savebar').hidden = false;
  $('status').textContent = statusText;
  bindEditor();
  render();
  loadDone().then((d) => { done = d; renderTree(); }).catch(() => {});
}

// ---------- démarrage ----------
$('repo').value = guessRepo();
const savedToken = localStorage.getItem(TOKEN_KEY);
if (savedToken) { $('token').value = savedToken; $('remember').checked = true; }

$('load').onclick = async () => {
  $('connect-err').textContent = '';
  try {
    await loadRemote();
    localStorage.setItem(REPO_KEY, $('repo').value.trim());
    if ($('remember').checked) localStorage.setItem(TOKEN_KEY, $('token').value.trim());
    else localStorage.removeItem(TOKEN_KEY);
    startEditor(`Connecté · ${$('repo').value.trim()}`);
  } catch (err) {
    $('connect-err').textContent = `Impossible de charger plan.json : ${err.message}`;
  }
};
$('load-local').onclick = async () => {
  try {
    plan = await (await fetch(`plan.json?t=${Date.now()}`, { cache: 'no-store' })).json();
    sha = null;
    startEditor('Hors ligne · export manuel');
  } catch (err) {
    $('connect-err').textContent = err.message;
  }
};
