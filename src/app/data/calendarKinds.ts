import type { Event } from './events';

/** Kinds of events the month view tells apart by color. Everything else keeps the regular blue. */
export const CALENDAR_KINDS = ['convention', 'gathering', 'children', 'lesson', 'meal', 'event'] as const;
export type CalendarKind = (typeof CALENDAR_KINDS)[number];

/** The feed has no kind of its own, so it is read from the event type and the title. */
export function getCalendarKind(event: Pick<Event, 'type' | 'title'>): CalendarKind | undefined {
  if (event.type === 'conference') return 'convention';
  const { he = '', en = '' } = event.title;
  const says = (hebrew: RegExp, english: RegExp) => (he ? hebrew.test(he) : english.test(en));
  if (says(/(ישיב|אסיפ)(ת|ות) (ה)?חבר(ים|ות)/, /(gathering|assembly|meeting) of (the )?friends/i)) return 'gathering';
  if (says(/ילד(ים|י|ות)(?![א-ת])/, /\b(children|kids)\b/i)) return 'children';
  const special = event.type === 'special';
  if (special && says(/(^|[^א-ת])ה?כנס(?![א-ת])/, /\b(convention|congress)\b/i)) return 'convention';
  if (says(/סעוד(ה|ת|ות)/, /\b(meal|feast)s?\b/i)) return 'meal';
  if (says(/שיעור/, /\blessons?\b/i)) return 'lesson';
  return special ? 'event' : undefined;
}

export const KIND_COLORS: Record<CalendarKind, string> = {
  convention: 'bg-purple-500 text-white border-purple-600',
  gathering: 'bg-rose-200 dark:bg-rose-800/60 text-rose-900 dark:text-rose-100 border-rose-400 dark:border-rose-600',
  children: 'bg-lime-200 dark:bg-lime-800/60 text-lime-900 dark:text-lime-100 border-lime-500 dark:border-lime-600',
  lesson: 'bg-orange-200 dark:bg-orange-800/60 text-orange-900 dark:text-orange-100 border-orange-400 dark:border-orange-600',
  meal: 'bg-fuchsia-200 dark:bg-fuchsia-800/60 text-fuchsia-900 dark:text-fuchsia-100 border-fuchsia-400 dark:border-fuchsia-600',
  event: 'bg-teal-200 dark:bg-teal-800/60 text-teal-900 dark:text-teal-100 border-teal-500 dark:border-teal-600',
};

export const KIND_LABELS: Record<CalendarKind, Record<string, string>> = {
  convention: {
    he: 'כנסים גדולים', en: 'Conventions', ru: 'Конгрессы', es: 'Congresos', de: 'Kongresse', it: 'Congressi',
    fr: 'Congrès', pt: 'Congressos', uk: 'Конгреси', tr: 'Kongreler', bg: 'Конгреси',
  },
  gathering: {
    he: 'אסיפות חברים', en: 'Gatherings of friends', ru: 'Собрания товарищей', es: 'Reuniones de amigos',
    de: 'Versammlungen der Freunde', it: 'Riunioni degli amici', fr: 'Assemblées des amis',
    pt: 'Reuniões de amigos', uk: 'Зібрання товаришів', tr: 'Dostlar toplantıları', bg: 'Събрания на другарите',
  },
  children: {
    he: 'ילדים', en: 'Children', ru: 'Дети', es: 'Niños', de: 'Kinder', it: 'Bambini',
    fr: 'Enfants', pt: 'Crianças', uk: 'Діти', tr: 'Çocuklar', bg: 'Деца',
  },
  lesson: {
    he: 'שיעורים', en: 'Lessons', ru: 'Уроки', es: 'Lecciones', de: 'Lektionen', it: 'Lezioni',
    fr: 'Leçons', pt: 'Aulas', uk: 'Уроки', tr: 'Dersler', bg: 'Уроци',
  },
  meal: {
    he: 'סעודות', en: 'Meals', ru: 'Трапезы', es: 'Comidas', de: 'Mahlzeiten', it: 'Pasti',
    fr: 'Repas', pt: 'Refeições', uk: 'Трапези', tr: 'Yemekler', bg: 'Трапези',
  },
  event: {
    he: 'אירועים', en: 'Events', ru: 'События', es: 'Eventos', de: 'Veranstaltungen', it: 'Eventi',
    fr: 'Événements', pt: 'Eventos', uk: 'Події', tr: 'Etkinlikler', bg: 'Събития',
  },
};
