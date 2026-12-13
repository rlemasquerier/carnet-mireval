// État « faite » des séances : Supabase si configuré, sinon localStorage.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js?v=10';

const LOCAL_KEY = 'carnet:done:v1';
const enabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const base = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/session_status`;
// Les nouvelles clés « sb_publishable_ » ne passent que dans l'en-tête apikey ; les anciennes clés anon (JWT) aussi en Bearer.
const headers = { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(SUPABASE_ANON_KEY.startsWith('sb_') ? {} : { Authorization: `Bearer ${SUPABASE_ANON_KEY}` }) };

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}; } catch { return {}; }
}
function writeLocal(done) { localStorage.setItem(LOCAL_KEY, JSON.stringify(done)); }

export const shared = enabled;

// Renvoie { [sessionId]: isoDate }
export async function loadDone() {
  if (!enabled) return readLocal();
  const res = await fetch(`${base}?select=session_id,done_at`, { headers });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  const done = Object.fromEntries((await res.json()).map((r) => [r.session_id, r.done_at]));
  // Reprise des séances cochées avant la mise en place de Supabase sur cet appareil.
  const local = readLocal();
  const missing = Object.entries(local).filter(([id]) => !done[id]);
  for (const [id, at] of missing) {
    await setDone(id, at).catch(() => {});
    done[id] = at;
  }
  if (missing.length) localStorage.removeItem(LOCAL_KEY);
  return done;
}

export async function setDone(id, at = new Date().toISOString()) {
  if (!enabled) { const d = readLocal(); d[id] = at; writeLocal(d); return; }
  const res = await fetch(base, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ session_id: id, done_at: at }),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
}

export async function clearDone(id) {
  if (!enabled) { const d = readLocal(); delete d[id]; writeLocal(d); return; }
  const res = await fetch(`${base}?session_id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
}
