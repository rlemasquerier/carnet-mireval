import { loadDone, setDone, clearDone, shared } from './status.js?v=3';
import { esc, weekRange, profileSvg, zoneOf, ZONES, currentWeekIndex, daysUntil, parseDate, fmtDay, stepMinutes, flattenSteps } from './common.js?v=3';

const $ = (id) => document.getElementById(id);
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

let plan;
let weekIdx = 0;
let done = {};

async function toggle(id) {
  const was = done[id];
  if (was) delete done[id]; else done[id] = new Date().toISOString();
  render();
  try {
    if (was) await clearDone(id); else await setDone(id, done[id]);
  } catch (err) {
    if (was) done[id] = was; else delete done[id];
    render();
    alert(`Impossible d'enregistrer (${err.message}). Vérifie la connexion et réessaie.`);
  }
}

function allSessions() { return plan.weeks.flatMap((w) => w.sessions); }

function renderHero() {
  const g = plan.goal;
  const all = allSessions();
  const n = all.filter((s) => done[s.id]).length;
  const d = daysUntil(g.date);
  const date = parseDate(g.date);
  $('hero').innerHTML = `
    <div>
      <div class="eyebrow">Objectif · ${fmtDay(date)} ${date.getFullYear()}</div>
      <h1>${esc(g.name)}</h1>
    </div>
    <div class="countdown">${d >= 0 ? `<b>J-${d}</b><span>${d === 0 ? "c'est aujourd'hui !" : 'avant le départ'}</span>` : `<b>✓</b><span>course passée</span>`}</div>
    <div class="facts">
      <span>${esc(g.distanceKm)} km</span><span>${esc(g.elevationM)} m D+</span><span>Objectif ${esc(g.targetTime)}</span>
    </div>
    <div class="progress"><i style="width:${all.length ? (n / all.length) * 100 : 0}%"></i></div>
    <div class="progress-label">${n} / ${all.length} séances faites</div>`;
}

function renderWeeks() {
  const now = plan.weeks.findIndex((w) => { const t = new Date(); const st = parseDate(w.start); return t >= st && t < new Date(st.getFullYear(), st.getMonth(), st.getDate() + 7); });
  $('weeks').innerHTML = plan.weeks
    .map((w, i) => `
      <button class="wk ${i === weekIdx ? 'active' : ''} ${i === now ? 'now' : ''}" data-i="${i}">
        <small>${i === now ? 'Cette semaine' : 'Semaine'}</small>
        <strong>S${w.number ?? i + 1}</strong>
        <div class="dots">${w.sessions.map((s) => `<i class="${done[s.id] ? 'done' : ''}"></i>`).join('')}</div>
      </button>`)
    .join('');
  $('weeks').querySelector('.active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

function totalMinutes(sessions) {
  return Math.round(sessions.reduce((a, s) => a + flattenSteps(s).reduce((b, st) => b + stepMinutes(st.detail), 0), 0));
}
function fmtMin(m) {
  const h = Math.floor(m / 60), r = m % 60;
  return h ? `${h}h${String(r).padStart(2, '0')}` : `${r} min`;
}

function renderWeek() {
  const w = plan.weeks[weekIdx];
  $('week-title').textContent = `Semaine ${w.number ?? weekIdx + 1}`;
  const nDone = w.sessions.filter((s) => done[s.id]).length;
  $('week-meta').textContent = `${weekRange(w)} · ${w.sessions.length} séances · ~${fmtMin(totalMinutes(w.sessions))} · ${nDone}/${w.sessions.length} faites`;
  $('prev').disabled = weekIdx === 0;
  $('next').disabled = weekIdx === plan.weeks.length - 1;
  if (!w.sessions.length) { $('sessions').innerHTML = '<p class="empty">Repos cette semaine.</p>'; return; }
  $('sessions').innerHTML = w.sessions
    .map((s, i) => `
      <div class="session ${done[s.id] ? 'done' : ''}" role="button" tabindex="0" data-id="${esc(s.id)}">
        <div>
          <div class="num">Séance ${i + 1}/${w.sessions.length}${s.key ? '<span class="badge">Clé</span>' : ''}</div>
          <h3>${esc(s.title)}</h3>
          <div class="stats"><span>⏱ <b>${esc(s.duration)}</b></span>${s.elevation ? `<span>⛰ <b>${esc(s.elevation)}</b></span>` : ''}</div>
        </div>
        <button class="check" data-toggle="${esc(s.id)}" aria-label="${done[s.id] ? 'Marquer comme non faite' : 'Marquer comme faite'}">${CHECK}</button>
        ${profileSvg(s, { height: 34 })}
      </div>`)
    .join('');
}

function legend(session) {
  const keys = new Set(flattenSteps(session).map((s) => zoneOf(s).key));
  return ZONES.filter((z) => keys.has(z.key)).map((z) => `<span><i style="background:var(--z-${z.key})"></i>${z.label}</span>`).join('');
}

function openSession(id) {
  const s = allSessions().find((x) => x.id === id);
  if (!s) return;
  const sheet = $('sheet');
  const isDone = !!done[s.id];
  sheet.innerHTML = `
    <div class="sheet-inner">
      <div class="sheet-top">
        <div>
          <div class="num" style="color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.08em">${s.key ? 'Séance clé' : 'Séance'}</div>
          <h2>${esc(s.title)}</h2>
        </div>
        <button class="close" aria-label="Fermer">×</button>
      </div>
      <div class="kpis">
        <div class="kpi"><small>Durée</small><b>${esc(s.duration)}</b></div>
        ${s.elevation ? `<div class="kpi"><small>Dénivelé</small><b>${esc(s.elevation)}</b></div>` : ''}
        ${isDone ? `<div class="kpi"><small>Faite le</small><b>${fmtDay(new Date(done[s.id]))}</b></div>` : ''}
      </div>
      ${s.description ? `<p class="desc">${esc(s.description)}</p>` : ''}
      <div class="big-profile">${profileSvg(s, { height: 80 })}<div class="legend">${legend(s)}</div></div>
      <div class="blocks">
        ${(s.blocks || []).map((b) => `
          <div class="block">
            ${b.label || b.repeat > 1 ? `<div class="block-head"><span>${esc(b.label || '')}</span>${b.repeat > 1 ? `<span class="rep">× ${esc(b.repeat)}</span>` : ''}</div>` : ''}
            ${b.steps.map((st) => `<div class="step"><i style="background:var(--z-${zoneOf(st).key})"></i><div><b>${esc(st.name)}</b><span>${esc(st.detail)}</span></div></div>`).join('')}
          </div>`).join('')}
      </div>
      <button class="cta ${isDone ? 'is-done' : ''}" data-toggle="${esc(s.id)}">${isDone ? '✓ Faite · annuler' : 'Marquer comme faite'}</button>
    </div>`;
  sheet.querySelector('.close').onclick = () => sheet.close();
  sheet.querySelector('.cta').onclick = async () => { const p = toggle(s.id); openSession(s.id); await p; openSession(s.id); };
  if (!sheet.open) sheet.showModal();
}

function render() {
  renderHero();
  renderWeeks();
  renderWeek();
}

function bind() {
  $('weeks').addEventListener('click', (e) => {
    const b = e.target.closest('.wk');
    if (b) { weekIdx = Number(b.dataset.i); render(); }
  });
  $('prev').onclick = () => { if (weekIdx > 0) { weekIdx--; render(); } };
  $('next').onclick = () => { if (weekIdx < plan.weeks.length - 1) { weekIdx++; render(); } };
  $('sessions').addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle]');
    if (t) { e.stopPropagation(); toggle(t.dataset.toggle); return; }
    const c = e.target.closest('.session');
    if (c) openSession(c.dataset.id);
  });
  $('sessions').addEventListener('keydown', (e) => {
    const c = e.target.closest('.session');
    if (c && (e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); openSession(c.dataset.id); }
  });
  $('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) $('sheet').close(); });
}

async function main() {
  const res = await fetch(`plan.json?t=${Date.now()}`, { cache: 'no-store' });
  plan = await res.json();
  try { done = await loadDone(); } catch (err) { console.error(err); }
  if (!shared) document.querySelector('.foot').textContent = 'Les séances cochées sont gardées sur cet appareil.';
  else document.querySelector('.foot').textContent = 'Les séances cochées sont synchronisées.';
  weekIdx = currentWeekIndex(plan);
  bind();
  render();
}

main().catch((err) => {
  document.querySelector('main').innerHTML = `<p class="empty">Impossible de charger le plan (${esc(err.message)}).</p>`;
});
