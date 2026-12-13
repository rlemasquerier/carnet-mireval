import { loadDone, setDone, clearDone } from './status.js?v=10';
import { loadPlan } from './db.js?v=10';
import { esc, weekRange, profileSvg, zoneOf, ZONES, currentWeekIndex, daysUntil, parseDate, fmtDay, stepMinutes, flattenSteps, sessionMinutes, sessionElevation, fmtMinutes } from './common.js?v=10';

const $ = (id) => document.getElementById(id);
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

let plan;
let weekIdx = 0;
let done = {};
let view = 'plan';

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

// ---------- Volume ----------
function weekVolumes() {
  return plan.weeks.map((w) => {
    const v = { planMin: 0, doneMin: 0, planElev: 0, doneElev: 0 };
    for (const s of w.sessions) {
      const m = sessionMinutes(s), e = sessionElevation(s);
      v.planMin += m; v.planElev += e;
      if (done[s.id]) { v.doneMin += m; v.doneElev += e; }
    }
    return v;
  });
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= v);
}

function volChart(vols, planKey, doneKey, color, fmt) {
  const W = 600, H = 220, top = 26, bottom = 30, left = 4;
  const n = vols.length;
  const max = niceMax(Math.max(...vols.map((v) => v[planKey]), 1));
  const slot = (W - left) / n;
  const bw = Math.min(34, slot * 0.66);
  const y = (val) => top + (H - top - bottom) * (1 - val / max);
  const now = plan.weeks.findIndex((w) => { const t = new Date(); const st = parseDate(w.start); return t >= st && t < new Date(st.getFullYear(), st.getMonth(), st.getDate() + 7); });
  let out = `<svg class="vol-chart" viewBox="0 0 ${W} ${H}" role="img">`;
  out += `<line x1="0" x2="${W}" y1="${H - bottom}" y2="${H - bottom}" stroke="var(--line)"/>`;
  vols.forEach((v, i) => {
    const cx = left + slot * i + slot / 2;
    const x = cx - bw / 2;
    out += `<rect class="planned" x="${x}" y="${y(v[planKey])}" width="${bw}" height="${H - bottom - y(v[planKey])}" rx="4"><title>Prévu : ${fmt(v[planKey])}</title></rect>`;
    if (v[doneKey] > 0) {
      out += `<rect x="${x}" y="${y(v[doneKey])}" width="${bw}" height="${H - bottom - y(v[doneKey])}" rx="4" fill="${color}"><title>Fait : ${fmt(v[doneKey])}</title></rect>`;
      out += `<text x="${cx}" y="${y(v[doneKey]) - 6}" text-anchor="middle" style="font-size:15px;fill:var(--ink);font-weight:600">${fmt(v[doneKey], true)}</text>`;
    }
    out += `<text x="${cx}" y="${H - 9}" text-anchor="middle" style="font-size:15px;${i === now ? 'fill:var(--accent);font-weight:700' : ''}">S${i + 1}</text>`;
  });
  return out + '</svg>';
}

function renderVolume() {
  const vols = weekVolumes();
  const sum = (k) => vols.reduce((a, v) => a + v[k], 0);
  const T = { planMin: sum('planMin'), doneMin: sum('doneMin'), planElev: sum('planElev'), doneElev: sum('doneElev') };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const shortMin = (m, compact) => { m = Math.round(m); if (!compact) return fmtMinutes(m); const h = Math.floor(m / 60); return h ? `${h}h${String(m % 60).padStart(2, '0')}` : `${m}'`; };
  const m = (e) => `${Math.round(e)} m`;
  const now = plan.weeks.findIndex((w) => { const t = new Date(); const st = parseDate(w.start); return t >= st && t < new Date(st.getFullYear(), st.getMonth(), st.getDate() + 7); });
  $('view-volume').innerHTML = `
    <div class="vol-totals">
      <div class="vol-total"><small>Temps couru</small><b>${fmtMinutes(T.doneMin)}</b> <span>/ ${fmtMinutes(T.planMin)}</span>
        <div class="bar"><i style="width:${pct(T.doneMin, T.planMin)}%;background:var(--accent)"></i></div></div>
      <div class="vol-total"><small>Dénivelé</small><b>${m(T.doneElev)}</b> <span>/ ${m(T.planElev)}</span>
        <div class="bar"><i style="width:${pct(T.doneElev, T.planElev)}%;background:var(--ok)"></i></div></div>
    </div>
    <div class="vol-card">
      <h3>Temps par semaine <small>séances cochées</small></h3>
      ${volChart(vols, 'planMin', 'doneMin', 'var(--accent)', shortMin)}
      <div class="vol-legend"><span><i style="background:var(--accent)"></i>Fait</span><span><i style="background:#ece5d6"></i>Prévu</span></div>
    </div>
    <div class="vol-card">
      <h3>Dénivelé par semaine <small>milieu des fourchettes du plan</small></h3>
      ${volChart(vols, 'planElev', 'doneElev', 'var(--ok)', (e) => `${Math.round(e)}`)}
      <div class="vol-legend"><span><i style="background:var(--ok)"></i>Fait (m D+)</span><span><i style="background:#ece5d6"></i>Prévu</span></div>
    </div>
    <div class="vol-card">
      <table class="vol-table">
        <thead><tr><th>Semaine</th><th class="num">Temps</th><th class="num">D+</th></tr></thead>
        <tbody>${vols.map((v, i) => `
          <tr class="${i === now ? 'now' : ''}">
            <td>S${i + 1} <span class="muted">${esc(weekRange(plan.weeks[i]))}</span></td>
            <td class="num">${fmtMinutes(v.doneMin)} <span class="muted">/ ${fmtMinutes(v.planMin)}</span></td>
            <td class="num">${m(v.doneElev)} <span class="muted">/ ${m(v.planElev)}</span></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function setView(v) {
  view = v;
  $('tab-plan').setAttribute('aria-selected', v === 'plan');
  $('tab-volume').setAttribute('aria-selected', v === 'volume');
  $('view-plan').hidden = v !== 'plan';
  $('view-volume').hidden = v !== 'volume';
  render();
}

function render() {
  renderHero();
  if (view === 'volume') { renderVolume(); return; }
  renderWeeks();
  renderWeek();
}

function bind() {
  $('tab-plan').onclick = () => setView('plan');
  $('tab-volume').onclick = () => setView('volume');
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
  plan = await loadPlan();
  try { done = await loadDone(); } catch (err) { console.error(err); }
  weekIdx = currentWeekIndex(plan);
  bind();
  render();
  const m = document.querySelector('main');
  m.classList.remove('is-loading');
  m.removeAttribute('aria-busy');
}

main().catch((err) => {
  document.querySelector('main').innerHTML = `<p class="empty">Impossible de charger le plan (${esc(err.message)}).</p>`;
});
