// Outils partagés entre la vue séances et le backoffice.

export const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function parseDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function fmtDay(date) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function weekRange(week) {
  const start = parseDate(week.start);
  return `${fmtDay(start)} – ${fmtDay(addDays(start, 6))}`;
}

// "15 min" → 15, "2:30 min" → 2.5, "45 sec" → 0.75, "1h10" → 70, "1h59 à 2h23" → 119
export function stepMinutes(detail) {
  const s = (detail || '').toLowerCase();
  let m;
  // Étape en distance avec une allure : "1 200 m en 5'18\" (4'25/km · 13,6 km/h · 53\" au 200 m)"
  const pace = s.match(/(\d+)'\s*(\d+)?"?\s*\/\s*km/);
  const km = s.match(/(\d+(?:[.,]\d+)?)\s*km\b(?!\s*\/)/);
  const meters = s.match(/(\d+(?:[ \u00a0\u202f]\d{3})*)\s*m\b/);
  if (pace && (km || meters)) {
    const dist = km ? Number(km[1].replace(',', '.')) : Number(meters[1].replace(/\D/g, '')) / 1000;
    return dist * (Number(pace[1]) + Number(pace[2] || 0) / 60);
  }
  if ((m = s.match(/(\d+)\s*h\s*(\d+)?/))) return Number(m[1]) * 60 + Number(m[2] || 0);
  if ((m = s.match(/(\d+):(\d+)\s*min/))) return Number(m[1]) + Number(m[2]) / 60;
  if ((m = s.match(/(\d+)\s*sec/))) return Number(m[1]) / 60;
  if ((m = s.match(/(\d+)\s*min/))) return Number(m[1]);
  return 5;
}

// Intensité 1 à 6, déduite du texte de l'étape.
export const ZONES = [
  { key: 'max', test: /maximale/, level: 6, label: 'Maximale' },
  { key: 'vhigh', test: /très élevée/, level: 5, label: 'Très intense' },
  { key: 'race', test: /intensité cible|allure course/, level: 4, label: 'Allure course' },
  { key: 'tempo', test: /soutenu/, level: 4, label: 'Soutenu' },
  { key: 'mod', test: /modéré/, level: 3, label: 'Modéré' },
  { key: 'rest', test: /détente/, level: 2, label: 'Détente' },
  { key: 'easy', test: /facile/, level: 1, label: 'Facile' },
];

export function zoneOf(step) {
  const s = `${step.name} ${step.detail}`.toLowerCase();
  return ZONES.find((z) => z.test.test(s)) || ZONES[ZONES.length - 1];
}

export function flattenSteps(session) {
  const out = [];
  for (const b of session.blocks || []) {
    const n = Math.max(1, Number(b.repeat) || 1);
    for (let i = 0; i < n; i++) for (const st of b.steps) out.push(st);
  }
  return out;
}

// Profil de la séance : barres SVG, largeur = durée, hauteur = intensité.
export function profileSvg(session, { height = 56 } = {}) {
  const steps = flattenSteps(session);
  const total = steps.reduce((a, s) => a + stepMinutes(s.detail), 0) || 1;
  const W = 600;
  let x = 0;
  const gap = steps.length > 40 ? 0.6 : 1.5;
  const rects = steps
    .map((s) => {
      const w = (stepMinutes(s.detail) / total) * W;
      const z = zoneOf(s);
      const h = (z.level / 6) * (height - 4) + 4;
      const r = `<rect x="${(x + gap / 2).toFixed(2)}" y="${(height - h).toFixed(2)}" width="${Math.max(0.8, w - gap).toFixed(2)}" height="${h.toFixed(2)}" rx="2" class="z-${z.key}"><title>${esc(s.name)} · ${esc(s.detail)}</title></rect>`;
      x += w;
      return r;
    })
    .join('');
  return `<svg class="profile" viewBox="0 0 ${W} ${height}" preserveAspectRatio="none" role="img" aria-label="Profil de la séance">${rects}</svg>`;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function currentWeekIndex(plan, today = new Date()) {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  for (let i = 0; i < plan.weeks.length; i++) {
    const s = parseDate(plan.weeks[i].start);
    if (t >= s && t < addDays(s, 7)) return i;
  }
  if (plan.weeks.length && t < parseDate(plan.weeks[0].start)) return 0;
  return plan.weeks.length - 1;
}

export function daysUntil(iso, today = new Date()) {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((parseDate(iso) - t) / 86400000);
}

export function sessionMinutes(session) {
  return flattenSteps(session).reduce((a, st) => a + stepMinutes(st.detail), 0);
}

// "220 à 260 m" → 240 (milieu de la fourchette), "600 m" → 600, vide → 0
export function sessionElevation(session) {
  const nums = (session.elevation || '').match(/\d+/g);
  if (!nums) return 0;
  const n = nums.map(Number);
  return n.length > 1 ? (n[0] + n[1]) / 2 : n[0];
}

export function fmtMinutes(m) {
  m = Math.round(m);
  const h = Math.floor(m / 60), r = m % 60;
  return h ? `${h}h${String(r).padStart(2, '0')}` : `${r} min`;
}
