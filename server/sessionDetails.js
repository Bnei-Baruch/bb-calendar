import { readFileSync } from 'fs';

// Conventions that fold sub-events into the longer event around them (cards layout).
// Same rule as isInside() in src/app/data/events.ts; keep the two in step.
const eventThemes = JSON.parse(readFileSync(new URL('../src/app/data/eventThemes.json', import.meta.url), 'utf8'));
const CARDS_THEMES = new Set(['oneplace']);

export function foldsDetails(parentId) {
  return CARDS_THEMES.has(eventThemes[parentId]);
}

function timeRange({ startTime, endTime }) {
  if (!startTime || !endTime || startTime === endTime) return null;
  const toMinutes = t => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const start = toMinutes(startTime), end = toMinutes(endTime);
  return { start, end: end < start ? end + 24 * 60 : end };
}

export function isInside(inner, outer) {
  if (inner.id === outer.id || inner.date !== outer.date || inner.parentId !== outer.parentId) return false;
  if (inner.scope && inner.scope !== outer.scope) return false;
  const a = timeRange(inner), b = timeRange(outer);
  return !!a && !!b && a.start >= b.start && a.end <= b.end && a.end - a.start < b.end - b.start;
}
