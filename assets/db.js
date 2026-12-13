// Lecture du plan depuis Supabase (clé publique, lecture seule).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js?v=10';

const rest = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1`;
const headers = {
  apikey: SUPABASE_ANON_KEY,
  ...(SUPABASE_ANON_KEY.startsWith('sb_') ? {} : { Authorization: `Bearer ${SUPABASE_ANON_KEY}` }),
};

async function get(path) {
  const res = await fetch(`${rest}/${path}`, { headers, cache: 'no-store' });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

// Assemble les lignes des tables en un objet plan { goal, weeks: [{ id, number, start, sessions }] }.
export function assemblePlan(goalRow, weekRows, sessionRows) {
  const g = goalRow || {};
  const weeks = [...weekRows]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((w, i) => ({ id: w.id, number: i + 1, start: w.start, sessions: [] }));
  const byId = new Map(weeks.map((w) => [w.id, w]));
  for (const s of [...sessionRows].sort((a, b) => a.position - b.position)) {
    byId.get(s.week_id)?.sessions.push({
      id: s.id,
      title: s.title,
      key: s.is_key,
      duration: s.duration || '',
      elevation: s.elevation || '',
      description: s.description || '',
      blocks: s.blocks || [],
    });
  }
  return {
    goal: {
      name: g.name || '',
      date: g.date || '',
      distanceKm: g.distance_km ?? '',
      elevationM: g.elevation_m ?? '',
      targetTime: g.target_time || '',
    },
    weeks,
  };
}

export async function loadPlan() {
  const [goals, weeks, sessions] = await Promise.all([
    get('plan_goal?select=*&id=eq.1'),
    get('weeks?select=*'),
    get('sessions?select=*'),
  ]);
  return assemblePlan(goals[0], weeks, sessions);
}
