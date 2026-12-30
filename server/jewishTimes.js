import { HebrewCalendar, Location, Zmanim, flags } from '@hebcal/core';

// Shabbat, holiday and fast times for staff. They are computed, never stored as events, so they cannot
// reach the public feed, Google Calendar, lineup or study materials.
//
// The rules reproduce the times the Events department announces (checked against its mails of 2025-2026):
// Shabbat starts 40 minutes before sunset, a fast starts 72 minutes before sunrise.
const TZ = 'Asia/Jerusalem';
const PLACE = new Location(32.0871, 34.8875, true, TZ, 'Petah Tikva', 'IL');
const CANDLE_MINS = 40;
const DAWN_MINS = 72;
// Sun degrees below the horizon at the end of the day
const SHABBAT_END_DEG = 8.5;
const FAST_END_DEG = 4.8;
const TISHA_BAV_END_DEG = 6.45;

/** Holidays shown by name. `he` is how the holiday is called in a title typed on the site. */
const HOLIDAYS = [
  { match: /^(Erev )?Rosh Hashana(?! LaBehemot)/, he: 'ראש השנה' },
  { match: /^(Erev )?Yom Kippur(?! Katan)/, he: 'כיפור' },
  { match: /^(Erev )?Sukkot/, he: 'סוכות' },
  { match: /^Shmini Atzeret/, he: 'שמיני עצרת' },
  { match: /^(Erev )?Simchat Torah/, he: 'שמחת תורה' },
  { match: /^Chanukah/, he: 'חנוכה' },
  { match: /^Tu BiShvat/, he: 'בשבט' },
  { match: /^(Erev )?Purim(?! Katan)|^Shushan Purim(?! Katan)/, he: 'פורים' },
  { match: /^(Erev )?Pesach(?! Sheni)/, he: 'פסח' },
  { match: /^Yom HaShoah/, he: 'שואה' },
  { match: /^Yom HaZikaron/, he: 'זיכרון' },
  { match: /^Yom HaAtzma/, he: 'עצמאות' },
  { match: /^Lag BaOmer/, he: 'בעומר' },
  { match: /^Yom Yerushalayim/, he: 'ירושלים' },
  { match: /^(Erev )?Shavuot/, he: 'שבועות' },
  { match: /^Tu B'Av/, he: 'באב' },
];

const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const MINUTE = 60 * 1000;
/** A start is shown up to a minute early and an end up to a minute late, never the other way round. */
const startTime = ms => clock.format(new Date(Math.floor(ms / MINUTE) * MINUTE));
const endTime = ms => clock.format(new Date(Math.ceil(ms / MINUTE) * MINUTE));

const zmanim = d => new Zmanim(PLACE, d, false);

function nameOf(ev) {
  const clean = s => s.replace(/\s*\d{4}$/, '').trim();
  return { he: clean(ev.render('he-x-NoNikud')), en: clean(ev.render('en')) };
}

function buildYear(year) {
  // A day on each side, for what begins on the evening of 31 December
  const events = HebrewCalendar.calendar({
    start: new Date(year, 0, 1, 12), end: new Date(year + 1, 0, 1, 12), il: true, sedrot: false, omer: false, noRoshChodesh: true,
  });
  const byDate = new Map();
  for (const ev of events) {
    const date = isoDate(ev.getDate().greg());
    byDate.set(date, [...(byDate.get(date) || []), ev]);
  }
  const isChag = d => (byDate.get(isoDate(d)) || []).some(ev => ev.getFlags() & flags.CHAG);
  const isShabbat = d => d.getDay() === 6;

  const out = [];
  const add = (d, kind, time, extra = {}) => out.push({ id: `jt-${isoDate(d)}-${kind}`, date: isoDate(d), kind, ...(time && { time }), ...extra });

  for (let d = new Date(year, 0, 1, 12); d.getFullYear() === year; d = addDays(d, 1)) {
    const next = addDays(d, 1);
    const z = zmanim(d);
    const evs = byDate.get(isoDate(d)) || [];

    // Names of holidays and fasts
    const seen = new Set();
    for (const ev of evs) {
      const desc = ev.getDesc();
      const fast = !!(ev.getFlags() & (flags.MINOR_FAST | flags.MAJOR_FAST)) && !desc.startsWith('Erev') && !desc.startsWith('Yom Kippur');
      const family = fast ? undefined : HOLIDAYS.find(h => h.match.test(desc))?.he;
      if (!fast && !family) continue;
      const name = nameOf(ev);
      if (seen.has(name.he)) continue;
      add(d, 'name', undefined, { id: `jt-${isoDate(d)}-name${seen.size || ''}`, name, family, fast });
      seen.add(name.he);

      // The fast of the firstborn has no fixed hours: it usually ends with a siyum in the morning
      if (fast && !/Bechorot/.test(desc)) {
        const tishaBAv = /^Tish'a B'Av/.test(desc);
        if (tishaBAv) add(addDays(d, -1), 'fastIn', startTime(zmanim(addDays(d, -1)).sunset().getTime()));
        else add(d, 'fastIn', startTime(z.sunrise().getTime() - DAWN_MINS * MINUTE));
        add(d, 'fastOut', endTime(z.tzeit(tishaBAv ? TISHA_BAV_END_DEG : FAST_END_DEG).getTime()));
      }
    }

    // Shabbat and holidays
    const today = isShabbat(d) || isChag(d);
    const tomorrow = isShabbat(next) || isChag(next);
    const nightfall = () => endTime(z.tzeit(SHABBAT_END_DEG).getTime());
    if (tomorrow) {
      // Before sunset, except into a holiday that follows Shabbat or another holiday
      if (isShabbat(next) || !today) {
        const kind = !isChag(next) ? 'shabbatIn' : isShabbat(next) ? 'shabbatHolidayIn' : 'holidayIn';
        add(d, kind, startTime(z.sunset().getTime() - CANDLE_MINS * MINUTE));
      } else {
        add(d, isShabbat(d) ? 'shabbatOutHolidayIn' : 'holidayIn', nightfall());
      }
    } else if (today) {
      const kind = !isChag(d) ? 'shabbatOut' : isShabbat(d) ? 'shabbatHolidayOut' : 'holidayOut';
      add(d, kind, nightfall());
    }
  }
  // Names first, then by the clock
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
}

const cache = new Map();

export function getJewishTimes(year) {
  if (!cache.has(year)) cache.set(year, buildYear(year));
  return cache.get(year);
}
