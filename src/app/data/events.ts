import type { Language } from '../utils/i18n';
import { getEventTheme, isCardsTheme } from './embedThemes';
import { getTodayInTz } from '../utils/timezone';
import weekEvents from './weekEvents.json';

export type EventType = 'regular' | 'conference' | 'holiday' | 'special';

export interface Event {
  id: string;
  type: EventType;
  date: string; // YYYY-MM-DD
  endDate?: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  title: Partial<Record<Language, string>>;
  description?: Partial<Record<Language, string>>;
  location?: string;
  studyLink?: string;
  private?: boolean;
  parentId?: string;
  scope?: 'global' | 'local' | 'ten';
  _db?: boolean;
  createdByRole?: string;
  recurrence?: 'daily' | 'weekly' | 'monthly' | 'custom';
  recurrenceEnd?: string;
  recurrenceId?: string;
  recurrenceDays?: string;
  /** Set when times were converted to the user's time zone: the untouched Israel-time event (use for editing). */
  _orig?: Event;
}

/** Event as stored (Israel time) — pass this to admin edit forms. */
export function rawEvent<T extends Event>(e: T): Event {
  return e._orig ?? e;
}

export function getEventTitle(event: Event, language: Language): string {
  return event.title[language] || event.title.en || event.title.he || '';
}

export function getEventDescription(event: Event, language: Language): string {
  return event.description?.[language] || event.description?.en || event.description?.he || '';
}

/** Description as share-text lines: bulleted when it has several lines. */
export function getDescriptionShareLines(event: Event, language: Language): string[] {
  const lines = (event.description?.[language] ?? '').split('\n').map(l => l.trim()).filter(Boolean);
  return lines.length > 1 ? lines.map(l => `• ${l}`) : lines;
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getEventsByDate(allEvents: Event[], date: string): Event[] {
  return allEvents
    .filter(e => e.date === date)
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
}

export function getEventById(allEvents: Event[], id: string): Event | undefined {
  return allEvents.find(e => e.id === id);
}

/** Today's date (YYYY-MM-DD) in the user's selected time zone (Israel until chosen). */
export function getIsraelToday(): string {
  return getTodayInTz();
}

/** Events (listed in weekEvents.json) whose page shows everything the calendar has in their dates. */
export function isWeekEvent(eventId: string | undefined): boolean {
  return !!eventId && (weekEvents as string[]).includes(eventId);
}

/** The convention that runs on this date, if any. */
export function getConventionOn(allEvents: Event[], date: string): Event | undefined {
  return allEvents.find(e => e.type === 'conference' && e.date <= date && (e.endDate || e.date) >= date);
}

/** What the week page lists for this viewer: like the calendar, it leaves out events not meant for the
    language. Convention sessions stay, as on the convention's own page. */
export function getWeekSource(allEvents: Event[], event: Event, language: Language, canEdit: boolean): Event[] {
  if (!isWeekEvent(event.id) || canEdit) return allEvents;
  return allEvents.filter(e => e.parentId || e.title?.[language]);
}

/** Day by day, all that happens in the week's dates, the sessions of a convention included. */
function getWeekSchedule(allEvents: Event[], event: Event): Record<string, Event[]> {
  const end = event.endDate || event.date;
  const byDate: Record<string, Event[]> = {};
  for (let d = event.date; d <= end;) {
    byDate[d] = [];
    const [yy, mm, dd] = d.split('-').map(Number);
    d = new Date(Date.UTC(yy, mm - 1, dd + 1)).toISOString().split('T')[0];
  }
  allEvents.forEach(e => {
    // The Israel date decides what belongs to the week; the shown date may differ in another time zone.
    const date = rawEvent(e).date;
    if (e.id === event.id || e.type === 'conference') return; // these name the days instead
    if (e.endDate && e.endDate !== date) {
      Object.keys(byDate).filter(d => d >= date && d <= e.endDate!).forEach(d => byDate[d].push(e));
    } else if (date >= event.date && date <= end) {
      (byDate[e.date] ??= []).push(e);
    }
  });
  Object.values(byDate).forEach(list => list.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime)));
  return byDate;
}

export function getContainerSchedule(allEvents: Event[], event: Event): Record<string, Event[]> {
  if (isWeekEvent(event.id)) return getWeekSchedule(allEvents, event);

  const isMultiDay = !!(event.endDate && event.endDate !== event.date);
  const endRange = isMultiDay ? event.endDate! : event.date;

  const byDate: Record<string, Event[]> = {};
  let d = event.date;
  while (d <= endRange) {
    byDate[d] = [];
    const [yy, mm, dd] = d.split('-').map(Number);
    const next = new Date(Date.UTC(yy, mm - 1, dd + 1));
    d = next.toISOString().split('T')[0];
  }

  const isContainer = event.type === 'conference' || event.type === 'holiday';
  allEvents
    .filter(e =>
      // children of a container may shift outside its range after time zone conversion
      ((isContainer && e.parentId === event.id) || (e.date >= event.date && e.date <= endRange)) &&
      e.id !== event.id &&
      !(e.endDate && e.endDate !== e.date) &&
      (isContainer ? e.parentId === event.id : !e.parentId)
    )
    .forEach(e => {
      if (!byDate[e.date]) byDate[e.date] = [];
      byDate[e.date].push(e);
    });

  Object.keys(byDate).forEach(date => {
    byDate[date].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
  });

  return byDate;
}

/** Minutes from midnight; an end before the start is past midnight. Null for timeless events. */
function getTimeRange(event: Event): { start: number; end: number } | null {
  if (!event.startTime || !event.endTime || event.startTime === event.endTime) return null;
  const start = toMinutes(event.startTime);
  const end = toMinutes(event.endTime);
  return { start, end: end < start ? end + 24 * 60 : end };
}

/** True when `inner` runs inside the longer `outer`. The same hours are two parallel events, not a detail. */
function isInside(inner: Event, outer: Event): boolean {
  if (inner.id === outer.id || inner.date !== outer.date || inner.parentId !== outer.parentId) return false;
  if (inner.scope && inner.scope !== outer.scope) return false;
  const a = getTimeRange(inner);
  const b = getTimeRange(outer);
  return !!a && !!b && a.start >= b.start && a.end <= b.end && a.end - a.start < b.end - b.start;
}

export interface SessionWithDetails {
  session: Event;
  details: Event[];
}

/** Folds sessions that run inside a longer session of the same day into that session's details.
    `conventionOnly` keeps regular calendar events apart, so a day trip does not swallow the lessons. */
export function groupSessionDetails(sessions: Event[], conventionOnly = false): SessionWithDetails[] {
  const folds = (inner: Event, outer: Event) => (!conventionOnly || !!inner.parentId) && isInside(inner, outer);
  const groups = sessions
    .filter(s => !sessions.some(other => folds(s, other)))
    .map(session => ({ session, details: [] as Event[] }));
  sessions.forEach(s => {
    if (groups.some(g => g.session.id === s.id)) return;
    groups.find(g => folds(s, g.session))?.details.push(s);
  });
  return groups;
}

/** Drops the detail events of conventions shown as cards, for views that list a whole day. */
export function withoutSessionDetails(allEvents: Event[]): Event[] {
  const byDay = new Map<string, Event[]>();
  allEvents.forEach(e => {
    const theme = getEventTheme(e.parentId);
    if (!theme || !isCardsTheme(theme)) return;
    const key = `${e.parentId}|${e.date}`;
    byDay.set(key, [...(byDay.get(key) || []), e]);
  });
  if (!byDay.size) return allEvents;
  return allEvents.filter(e =>
    !(byDay.get(`${e.parentId}|${e.date}`) || []).some(other => isInside(e, other))
  );
}

export function getMonthEvents(allEvents: Event[], year: number, month: number): Map<string, Event[]> {
  const monthStr = String(month).padStart(2, '0');
  const prefix = `${year}-${monthStr}`;

  const monthEvents = allEvents.filter(e => e.date.startsWith(prefix));
  const eventsByDay = new Map<string, Event[]>();

  monthEvents.forEach(event => {
    const existing = eventsByDay.get(event.date) || [];
    eventsByDay.set(event.date, [...existing, event]);
  });

  return eventsByDay;
}
