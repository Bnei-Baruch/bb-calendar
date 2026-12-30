import { useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Event, getConventionOn, getEventTitle, groupSessionDetails } from '../data/events';
import { Language, useTranslation } from '../utils/i18n';
import { ScheduleCards, ScheduleLegend } from './ScheduleCards';

interface WeekDaysProps {
  event: Event;
  allEvents: Event[];
  scheduleByDate: Record<string, Event[]>;
  dates: string[];
  language: Language;
  renderActions: (session: Event) => ReactNode;
  renderBadge: (session: Event) => ReactNode;
  renderAdd: (date: string) => ReactNode;
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

/** All the days of a week one after the other. Each day opens and closes by its heading. */
export function WeekDays({
  event, allEvents, scheduleByDate, dates, language, renderActions, renderBadge, renderAdd,
}: WeekDaysProps) {
  const t = useTranslation(language);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const toggle = (date: string) => setClosed(prev => {
    const next = new Set(prev);
    if (!next.delete(date)) next.add(date);
    return next;
  });

  return (
    <div className="flex flex-col gap-4">
      {dates.map(date => {
        const convention = getConventionOn(allEvents, date);
        const title = convention
          ? `${getEventTitle(convention, language)} - ${t.day} ${daysBetween(convention.date, date) + 1}`
          : getEventTitle(event, language);
        const day = new Date(`${date}T00:00:00`);
        const open = !closed.has(date);
        const sessions = scheduleByDate[date];
        return (
          <section key={date}>
            <h3>
              <button
                type="button"
                onClick={() => toggle(date)}
                aria-expanded={open}
                aria-controls={`day-${date}`}
                className="w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-2xl text-start"
                style={{
                  background: 'var(--embed-card-head-bg)',
                  border: `2px solid ${convention ? 'var(--embed-card-head-fg)' : 'transparent'}`,
                }}
              >
                <span>
                  <span className="block text-lg font-bold leading-snug" style={{ color: 'var(--embed-card-head-fg)' }}>{title}</span>
                  <span className="block text-sm mt-0.5" style={{ color: 'var(--embed-card-head-sub)' }}>
                    {day.toLocaleDateString(language, { weekday: 'long' })}
                    {', '}
                    <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{format(day, 'dd.MM.yyyy')}</span>
                  </span>
                </span>
                <span className="flex-shrink-0" style={{ color: 'var(--embed-card-head-sub)' }}>
                  {open ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </span>
              </button>
            </h3>
            {open && (
              <div id={`day-${date}`} className="mt-3">
                {sessions.length > 0 ? (
                  <ScheduleCards
                    sessions={sessions}
                    language={language}
                    renderActions={renderActions}
                    renderBadge={renderBadge}
                    week={{ pale: !convention }}
                  />
                ) : (
                  <div className="py-4 text-center text-sm" style={{ color: 'var(--embed-fg-subtle)' }}>{t.noEvents}</div>
                )}
                {renderAdd(date)}
              </div>
            )}
          </section>
        );
      })}
      <ScheduleLegend
        sessions={dates.flatMap(date => groupSessionDetails(scheduleByDate[date], true).map(g => g.session))}
        language={language}
      />
    </div>
  );
}
