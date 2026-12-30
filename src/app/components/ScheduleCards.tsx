import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Event, getEventTitle, groupSessionDetails } from '../data/events';
import type { Language } from '../utils/i18n';
import { EventDescription } from './EventDescription';

type ActivityKind = 'lesson' | 'gathering' | 'meal' | 'ten' | 'event' | 'break';

/** The feed has no activity type, so it is read from the title. First match wins. */
const ACTIVITY_RULES: { kind: ActivityKind; he: RegExp; en: RegExp }[] = [
  { kind: 'break', he: /הפסקה/, en: /\bbreak\b/i },
  { kind: 'lesson', he: /שיעור/, en: /\blesson\b/i },
  { kind: 'gathering', he: /ישיבת חברים/, en: /(gathering|assembly) of (the )?friends/i },
  { kind: 'meal', he: /סעוד/, en: /\bmeal\b/i },
  { kind: 'ten', he: /עשירי/, en: /\btens?\b/i },
];

export function getActivityKind(event: Event): ActivityKind {
  const { he, en } = event.title;
  const rule = ACTIVITY_RULES.find(r => (he ? r.he.test(he) : !!en && r.en.test(en)));
  return rule?.kind ?? 'event';
}

const LEGEND_ORDER = ['lesson', 'gathering', 'meal', 'ten', 'event'] as const;

const ACTIVITY_LABELS: Record<(typeof LEGEND_ORDER)[number], Record<string, string>> = {
  lesson: {
    he: 'שיעור', en: 'Lesson', ru: 'Урок', es: 'Lección', de: 'Lektion', it: 'Lezione',
    fr: 'Leçon', pt: 'Lição', uk: 'Урок', tr: 'Ders', bg: 'Урок',
  },
  gathering: {
    he: 'ישיבת חברים', en: 'Gathering of friends', ru: 'Собрание товарищей', es: 'Reunión de amigos',
    de: 'Versammlung der Freunde', it: 'Riunione degli amici', fr: 'Assemblée des amis',
    pt: 'Reunião de amigos', uk: 'Зібрання товаришів', tr: 'Dostlar toplantısı', bg: 'Събрание на другарите',
  },
  meal: {
    he: 'סעודה', en: 'Meal', ru: 'Трапеза', es: 'Comida', de: 'Mahlzeit', it: 'Pasto',
    fr: 'Repas', pt: 'Refeição', uk: 'Трапеза', tr: 'Yemek', bg: 'Трапеза',
  },
  ten: {
    he: 'עשיריות', en: 'Tens', ru: 'Десятки', es: 'Dieces', de: 'Zehnergruppen', it: 'Decine',
    fr: 'Dizaines', pt: 'Dezenas', uk: 'Десятки', tr: 'Onlu gruplar', bg: 'Десятки',
  },
  event: {
    he: 'אירוע', en: 'Event', ru: 'Событие', es: 'Evento', de: 'Veranstaltung', it: 'Evento',
    fr: 'Événement', pt: 'Evento', uk: 'Подія', tr: 'Etkinlik', bg: 'Събитие',
  },
};

const SHOW_DETAILS: Record<string, string> = {
  he: 'פירוט התוכנית', en: 'Program details', ru: 'Подробная программа', es: 'Detalles del programa',
  de: 'Programmdetails', it: 'Dettagli del programma', fr: 'Détails du programme', pt: 'Detalhes do programa',
  uk: 'Детальна програма', tr: 'Program ayrıntıları', bg: 'Подробна програма',
};

const HIDE_DETAILS: Record<string, string> = {
  he: 'סגירת פירוט', en: 'Hide details', ru: 'Скрыть подробности', es: 'Ocultar detalles',
  de: 'Details ausblenden', it: 'Nascondi dettagli', fr: 'Masquer les détails', pt: 'Ocultar detalhes',
  uk: 'Сховати подробиці', tr: 'Ayrıntıları gizle', bg: 'Скрий подробностите',
};

/** "2:40" -> "02:40", as the calendar holds both. */
const padTime = (time: string) => time.padStart(5, '0');

function TimeRange({ event, className = '', color }: { event: Event; className?: string; color: string }) {
  if (!event.startTime || !event.endTime || event.startTime === event.endTime) return null;
  return (
    <span className={`inline-flex whitespace-nowrap ${className}`} style={{ color, fontVariantNumeric: 'tabular-nums' }}>
      <span dir="ltr">{padTime(event.startTime)}</span>
      <span>-</span>
      <span dir="ltr">{padTime(event.endTime)}</span>
    </span>
  );
}

interface ScheduleCardsProps {
  sessions: Event[];
  language: Language;
  renderActions: (session: Event) => ReactNode;
  renderBadge: (session: Event) => ReactNode;
  /** One day of a week page: special events stand out, days outside a convention are paler,
      only convention sessions fold, and the legend is left to the page. */
  week?: { pale: boolean };
}

export function ScheduleLegend({ sessions, language }: { sessions: Event[]; language: Language }) {
  const kinds = new Set(sessions.map(getActivityKind));
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 mt-5 text-sm" style={{ color: 'var(--embed-fg-muted)' }}>
      {LEGEND_ORDER.filter(kind => kinds.has(kind)).map(kind => (
        <span key={kind} className="inline-flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded flex-shrink-0" style={{ background: `var(--embed-act-${kind})` }} />
          {ACTIVITY_LABELS[kind][language] ?? ACTIVITY_LABELS[kind].en}
        </span>
      ))}
    </div>
  );
}

export function ScheduleCards({ sessions, language, renderActions, renderBadge, week }: ScheduleCardsProps) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpenIds(prev => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const groups = groupSessionDetails(sessions, !!week);

  return (
    <div>
      <div className="flex flex-col gap-3">
        {groups.map(({ session, details }) => {
          const kind = getActivityKind(session);
          const title = getEventTitle(session, language);
          const description = session.description?.[language];

          if (kind === 'break' && !details.length && !description) {
            return (
              <div
                key={session.id}
                className="flex items-center gap-3 px-5 py-3.5 rounded-2xl font-semibold group/session"
                style={{ background: 'var(--embed-card-break-bg)', color: 'var(--embed-fg-muted)' }}
              >
                <TimeRange event={session} color="var(--embed-fg-muted)" />
                <span className="flex items-center gap-2 flex-wrap">{title}{renderActions(session)}</span>
              </div>
            );
          }

          const open = openIds.has(session.id);
          const detailsId = `details-${session.id}`;
          const highlight = !!week && session.type === 'special';
          const stripe = highlight ? 'var(--embed-act-gathering)' : `var(--embed-act-${kind === 'break' ? 'event' : kind})`;
          return (
            <div
              key={session.id}
              className="px-5 py-4 rounded-2xl"
              style={{
                background: highlight
                  ? 'color-mix(in srgb, var(--embed-act-gathering) 18%, var(--embed-card-bg))'
                  : 'var(--embed-card-bg)',
                borderInlineStart: `7px solid ${week?.pale && !highlight ? `color-mix(in srgb, ${stripe} 55%, var(--embed-card-bg))` : stripe}`,
                borderStartStartRadius: 4,
                borderEndStartRadius: 4,
              }}
            >
              <div className="group/session">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <TimeRange event={session} className="text-[15px] font-bold" color="var(--embed-card-time)" />
                  {renderBadge(session)}
                </div>
                <div className="flex items-start gap-2 flex-wrap mt-1">
                  <p className="text-lg font-bold leading-snug" style={{ color: 'var(--embed-fg)' }}>{title}</p>
                  {renderActions(session)}
                </div>
                {description && (
                  <EventDescription text={description} className="text-[15px] mt-0.5" style={{ color: 'var(--embed-fg-muted)' }} />
                )}
              </div>

              {details.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => toggle(session.id)}
                    aria-expanded={open}
                    aria-controls={detailsId}
                    className="mt-2 inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-sm font-semibold"
                    style={{ background: 'var(--embed-bg-muted)', color: 'var(--embed-card-detail-time)' }}
                  >
                    {open ? (HIDE_DETAILS[language] ?? HIDE_DETAILS.en) : (SHOW_DETAILS[language] ?? SHOW_DETAILS.en)}
                    {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {open && (
                    <ul id={detailsId} className="mt-3 flex flex-col gap-2.5">
                      {details.map(detail => (
                        <li key={detail.id} className="flex items-start gap-3 text-[15px] group/session">
                          <TimeRange event={detail} className="font-semibold" color="var(--embed-card-detail-time)" />
                          <div style={{ color: 'var(--embed-card-detail-fg)' }}>
                            {getEventTitle(detail, language)}
                            <EventDescription text={detail.description?.[language]} className="text-sm" style={{ color: 'var(--embed-fg-muted)' }} />
                          </div>
                          {renderActions(detail)}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {!week && <ScheduleLegend sessions={groups.map(g => g.session)} language={language} />}
    </div>
  );
}
