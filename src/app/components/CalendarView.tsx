import React, { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router';
import { ChevronLeft, ChevronRight, X, Pencil, Trash2 } from 'lucide-react';
import { Button } from './ui/button';
import { Language, useTranslation } from '../utils/i18n';
import { getMonthEvents, getIsraelToday, withoutSessionDetails, Event } from '../data/events';
import { useEvents } from '../context/EventsContext';
import { isHoliday, isMemorialDay } from './HolidaysView';
import { CALENDAR_KINDS, KIND_COLORS, KIND_LABELS, getCalendarKind } from '../data/calendarKinds';
import { JewishTime, fetchJewishTimes, getJewishTimeLabel, JEWISH_TIME_HINT } from '../data/jewishTimes';
import { format, parseISO, eachDayOfInterval } from 'date-fns';
import { isAdmin, isAdminOrTranslator } from '../admin/AdminGuard';
import { AddEventModal } from '../admin/AddEventModal';
import { adminApi } from '../admin/adminApi';

interface MultiDayEvent {
  id: string;
  title: Event['title'];
  description?: Event['description'];
  type: Event['type'];
  startDate: string;
  endDate: string;
  allDates: string[];
}

// Subtle bg tints per day-of-week column (Sun=0 … Sat=6)
const DAY_BG = [
  'bg-blue-50/60   dark:bg-blue-900/10',
  'bg-orange-50/60 dark:bg-orange-900/10',
  'bg-emerald-50/60 dark:bg-emerald-900/10',
  'bg-rose-50/60   dark:bg-rose-900/10',
  'bg-violet-50/60 dark:bg-violet-900/10',
  'bg-amber-50/60  dark:bg-amber-900/10',
  'bg-cyan-50/60   dark:bg-cyan-900/10',
];
const DAY_HEADER_BG = [
  'bg-blue-100/80   dark:bg-blue-900/20',
  'bg-orange-100/80 dark:bg-orange-900/20',
  'bg-emerald-100/80 dark:bg-emerald-900/20',
  'bg-rose-100/80   dark:bg-rose-900/20',
  'bg-violet-100/80 dark:bg-violet-900/20',
  'bg-amber-100/80  dark:bg-amber-900/20',
  'bg-cyan-100/80   dark:bg-cyan-900/20',
];
const DAY_TEXT = [
  'text-blue-700   dark:text-blue-300',
  'text-orange-700 dark:text-orange-300',
  'text-emerald-700 dark:text-emerald-300',
  'text-rose-700   dark:text-rose-300',
  'text-violet-700 dark:text-violet-300',
  'text-amber-700  dark:text-amber-300',
  'text-cyan-700   dark:text-cyan-300',
];

export function CalendarView() {
  const { language } = useOutletContext<{ language: Language }>();
  const t = useTranslation(language);
  const navigate = useNavigate();
  const isRTL = language === 'he';

  const { events: allEvents, refetch } = useEvents();
  const [currentYear, setCurrentYear] = useState(() => parseInt(getIsraelToday().slice(0, 4)));
  const [currentMonth, setCurrentMonth] = useState(() => parseInt(getIsraelToday().slice(5, 7)) - 1);
  const [popupDay, setPopupDay] = useState<number | null>(null);
  // Empty for whoever may not see private events. Only this view shows them.
  const [jewishTimes, setJewishTimes] = useState<JewishTime[]>([]);
  useEffect(() => {
    let current = true;
    fetchJewishTimes(currentYear).then(times => { if (current) setJewishTimes(times); });
    return () => { current = false; };
  }, [currentYear]);
  const [addEventDate, setAddEventDate] = useState<string | null>(null);
  const [editEvent, setEditEvent] = useState<Event | null>(null);
  const admin = isAdmin();
  const canEdit = isAdminOrTranslator();
  const displayEvents = withoutSessionDetails(canEdit ? allEvents : allEvents.filter(e => !!e.title?.[language]));

  const monthEvents = getMonthEvents(displayEvents, currentYear, currentMonth + 1);

  const getMultiDayEvents = (): MultiDayEvent[] => {
    return displayEvents
      .filter(e => e.endDate && e.endDate !== e.date)
      .map(e => {
        const allDates = eachDayOfInterval({ start: parseISO(e.date), end: parseISO(e.endDate!) })
          .map(d => format(d, 'yyyy-MM-dd'));
        return { id: e.id, title: e.title, description: e.description, type: e.type, startDate: e.date, endDate: e.endDate!, allDates };
      });
  };

  const multiDayEvents = getMultiDayEvents();

  const goToToday = () => {
    const today = getIsraelToday();
    setCurrentMonth(parseInt(today.slice(5, 7)) - 1);
    setCurrentYear(parseInt(today.slice(0, 4)));
  };

  const navigateMonth = (direction: 'prev' | 'next') => {
    if (direction === 'prev') {
      if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(currentYear - 1); }
      else setCurrentMonth(currentMonth - 1);
    } else {
      if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(currentYear + 1); }
      else setCurrentMonth(currentMonth + 1);
    }
  };

  const locale = language === 'he' ? 'he-IL' : language;
  const monthNames = Array.from({ length: 12 }, (_, i) =>
    new Date(2000, i, 1).toLocaleDateString(locale, { month: 'long' })
  );

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const days: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  const handleDayClick = (day: number) => {
    const date = format(new Date(currentYear, currentMonth, day), 'yyyy-MM-dd');
    navigate(`/?date=${date}`);
  };

  const handleEventClick = (eventId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigate(`/event/${eventId}?from=year`);
  };

  const parentEventIds = new Set(multiDayEvents.map(md => md.id));

  const getAllEventsForDay = (day: number): Event[] => {
    const dateStr = format(new Date(currentYear, currentMonth, day), 'yyyy-MM-dd');
    const dayEvents = monthEvents.get(dateStr) || [];
    return dayEvents
      .filter(evt => !parentEventIds.has(evt.id))
      .sort((a, b) => {
        const toMin = (t: string) => { if (!t) return -1; const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
        return toMin(a.startTime) - toMin(b.startTime);
      });
  };

  const getSingleDayHolidaysForWeek = (week: (number | null)[]) => {
    return week
      .map((day, colIndex) => {
        if (!day) return null;
        const dateStr = format(new Date(currentYear, currentMonth, day), 'yyyy-MM-dd');
        const dayEvents = monthEvents.get(dateStr) || [];
        const holiday = dayEvents.find(e => isHoliday(e) && (!e.endDate || e.endDate === e.date));
        return holiday ? { event: holiday, colIndex } : null;
      })
      .filter(Boolean) as { event: Event; colIndex: number }[];
  };

  /** Wide screens list every event, holidays first. Narrow ones show holidays as bars, three events and "+N". */
  const getEventsForDay = (day: number): { event: Event; wideOnly: boolean }[] => {
    const all = getAllEventsForDay(day);
    return [
      ...all.filter(isHoliday).map(event => ({ event, wideOnly: true })),
      ...all.filter(e => !isHoliday(e)).map((event, i) => ({ event, wideOnly: i >= 3 })),
    ];
  };
  const getMoreEventsCount = (day: number): number => Math.max(0, getAllEventsForDay(day).filter(e => !isHoliday(e)).length - 3);

  /** Staff-only times of the day. A holiday the calendar already shows is not named twice. */
  const getJewishTimesForDay = (day: number): JewishTime[] => {
    const dateStr = format(new Date(currentYear, currentMonth, day), 'yyyy-MM-dd');
    // Titles are typed by hand, so compare without yod and vav ("כפור" is "כיפור")
    const plain = (s: string) => s.replace(/[יו]/g, '');
    const isNamed = (family: string) => displayEvents.some(e =>
      isHoliday(e) && e.date <= dateStr && (e.endDate || e.date) >= dateStr && plain(e.title.he || '').includes(plain(family)));
    return jewishTimes.filter(item => item.date === dateStr && !(item.family && isNamed(item.family)));
  };

  const israelToday = getIsraelToday();
  const isToday = (day: number | null): boolean => {
    if (!day) return false;
    const [ty, tm, td] = israelToday.split('-').map(Number);
    return day === td && currentMonth === tm - 1 && currentYear === ty;
  };

  const isCurrentMonth = currentMonth === parseInt(israelToday.slice(5, 7)) - 1 && currentYear === parseInt(israelToday.slice(0, 4));

  const getEventColor = (event: Event | MultiDayEvent): string => {
    if (event.type === 'holiday') return 'bg-green-500 text-white border-green-600';
    const kind = getCalendarKind(event);
    return kind ? KIND_COLORS[kind] : 'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200 border-blue-300 dark:border-blue-700';
  };

  const getHolidayColor = (event: Event): string => isMemorialDay(event)
    ? 'bg-sky-200 dark:bg-sky-800/60 text-sky-900 dark:text-sky-100'
    : 'bg-amber-200 dark:bg-amber-800/60 text-amber-900 dark:text-amber-100';

  const getMultiDayEventsForWeek = (week: (number | null)[]) => {
    const weekStart = week.find(d => d !== null);
    const weekEnd = week[week.length - 1];
    if (!weekStart || !weekEnd) return [];
    const weekStartDate = format(new Date(currentYear, currentMonth, weekStart), 'yyyy-MM-dd');
    const weekEndDate   = format(new Date(currentYear, currentMonth, weekEnd),   'yyyy-MM-dd');

    return multiDayEvents
      .filter(mdEvent => {
        const [esy, esm] = mdEvent.startDate.split('-').map(Number);
        const [eey, eem] = mdEvent.endDate.split('-').map(Number);
        const inMonth =
          (esy === currentYear && esm === currentMonth + 1) ||
          (eey === currentYear && eem === currentMonth + 1) ||
          ((esy < currentYear || (esy === currentYear && esm < currentMonth + 1)) &&
           (eey > currentYear || (eey === currentYear && eem > currentMonth + 1)));
        return inMonth && mdEvent.endDate >= weekStartDate && mdEvent.startDate <= weekEndDate;
      })
      .map(mdEvent => {
        let startCol = 0, span = 0;
        week.forEach((day, index) => {
          if (!day) return;
          const dayDate = format(new Date(currentYear, currentMonth, day), 'yyyy-MM-dd');
          if (dayDate >= mdEvent.startDate && dayDate <= mdEvent.endDate) {
            if (span === 0) startCol = index;
            span++;
          }
        });
        return { event: mdEvent, startCol, span };
      })
      .filter(item => item.span > 0);
  };

  const shortDayNames: Record<string, string[]> = {
    he: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'],
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
    de: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
    it: ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'],
    fr: ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'],
    pt: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    uk: ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    tr: ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'],
    bg: ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
  };

  const popupEvents = popupDay ? getAllEventsForDay(popupDay) : [];

  return (
    <div className={`container mx-auto px-2 sm:px-4 py-4 sm:py-8 ${isRTL ? 'rtl' : 'ltr'}`} dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="max-w-[1400px] mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-4 sm:mb-6 gap-2">
          <Button variant="outline" size="icon" onClick={() => navigateMonth('prev')} className="shrink-0">
            {isRTL ? <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" /> : <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />}
          </Button>

          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3">
            <select
              value={currentMonth}
              onChange={(e) => setCurrentMonth(Number(e.target.value))}
              className="px-2 sm:px-3 py-1 sm:py-1.5 border border-gray-300 dark:border-gray-600 rounded-md text-sm sm:text-base font-semibold bg-white dark:bg-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {monthNames.map((month, index) => (
                <option key={index} value={index}>{month}</option>
              ))}
            </select>
            <select
              value={currentYear}
              onChange={(e) => setCurrentYear(Number(e.target.value))}
              className="px-2 sm:px-3 py-1 sm:py-1.5 border border-gray-300 dark:border-gray-600 rounded-md text-sm sm:text-base font-semibold bg-white dark:bg-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {Array.from({ length: 10 }, (_, i) => 2020 + i).map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
            {!isCurrentMonth && (
              <button
                onClick={goToToday}
                className="px-3 py-1 text-sm font-semibold rounded-md border border-blue-300 dark:border-blue-600 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
              >
                {t.today}
              </button>
            )}
          </div>

          <Button variant="outline" size="icon" onClick={() => navigateMonth('next')} className="shrink-0">
            {isRTL ? <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" /> : <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />}
          </Button>
        </div>

        <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden bg-white dark:bg-gray-900">
          {/* Day column headers */}
          <div className="grid grid-cols-7">
            {shortDayNames[language].map((day, index) => (
              <div
                key={index}
                className={`
                  flex items-center justify-center py-3 sm:py-4
                  ${DAY_HEADER_BG[index]}
                  ${isRTL ? 'border-l border-gray-200 dark:border-gray-700 last:border-l-0' : 'border-r border-gray-200 dark:border-gray-700 last:border-r-0'}
                `}
              >
                <span className={`inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full font-bold text-sm sm:text-base ${DAY_TEXT[index]}`}
                  style={{ background: 'rgba(255,255,255,0.5)' }}>
                  {day}
                </span>
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div>
            {weeks.map((week, weekIndex) => {
              const multiDayEventsInWeek = getMultiDayEventsForWeek(week);
              const singleDayHolidaysInWeek = getSingleDayHolidaysForWeek(week);

              const getSpacerBarsForCell = (day: number, dayIndex: number) => {
                const dateStr = format(new Date(currentYear, currentMonth, day), 'yyyy-MM-dd');
                const multiCount = multiDayEventsInWeek.filter(item =>
                  dateStr >= item.event.startDate && dateStr <= item.event.endDate
                ).length;
                const hasHoliday = singleDayHolidaysInWeek.some(item => item.colIndex === dayIndex);
                if (hasHoliday) {
                  return multiDayEventsInWeek.length + 1;
                }
                return multiCount;
              };
              // Bars sit at fixed rows of the week, so a cell leaves room down to the lowest bar that crosses it
              const getBarRowsForCell = (dayIndex: number) =>
                multiDayEventsInWeek.reduce((rows, item, barIndex) =>
                  dayIndex >= item.startCol && dayIndex < item.startCol + item.span ? barIndex + 1 : rows, 0);
              return (
                <div key={weekIndex} className="border-b border-gray-200 dark:border-gray-700 last:border-b-0 relative">
                  {/* Multi-day event bars */}
                  {multiDayEventsInWeek.map((item, barIndex) => {
                    const dayDate = week[item.startCol];
                    if (!dayDate) return null;
                    const dateStr = format(new Date(currentYear, currentMonth, dayDate), 'yyyy-MM-dd');
                    const isFirst = dateStr === item.event.startDate;
                    const isLast  = dateStr === item.event.endDate;
                    const leftPct = (item.startCol / 7) * 100;
                    const widthPct = (item.span / 7) * 100;
                    return (
                      <div
                        key={barIndex}
                        onClick={(e) => { e.stopPropagation(); handleEventClick(item.event.id, e); }}
                        className={`
                          absolute cursor-pointer hover:opacity-90 transition-opacity z-10
                          h-6 flex items-center px-2 text-xs font-semibold
                          ${getEventColor(item.event)}
                          ${isRTL
                            ? (isFirst ? 'rounded-r-md' : '') + ' ' + (isLast ? 'rounded-l-md' : '')
                            : (isFirst ? 'rounded-l-md' : '') + ' ' + (isLast ? 'rounded-r-md' : '')}
                        `}
                        style={{
                          top: `${44 + barIndex * 28}px`,
                          [isRTL ? 'right' : 'left']: `calc(${leftPct}% + 8px)`,
                          width: `calc(${widthPct}% - 16px)`,
                        }}
                        title={item.event.description?.[language]}
                      >
                        <span className="truncate">{item.event.title[language]}</span>
                      </div>
                    );
                  })}

                  {/* Single-day holiday bars — all at the same vertical level (wide screens list holidays inside the day) */}
                  {singleDayHolidaysInWeek.map((item, idx) => {
                    const barIndex = multiDayEventsInWeek.length; // same row for all
                    const leftPct = (item.colIndex / 7) * 100;
                    const widthPct = (1 / 7) * 100;
                    return (
                      <div
                        key={`h-${idx}`}
                        onClick={(e) => { e.stopPropagation(); handleEventClick(item.event.id, e); }}
                        className={`
                          absolute cursor-pointer hover:opacity-90 transition-opacity z-10
                          h-6 flex lg:hidden items-center px-2 text-xs font-semibold rounded-md
                          ${getHolidayColor(item.event)}
                        `}
                        style={{
                          top: `${44 + barIndex * 28}px`,
                          [isRTL ? 'right' : 'left']: `calc(${leftPct}% + 4px)`,
                          width: `calc(${widthPct}% - 8px)`,
                        }}
                        title={item.event.description?.[language]}
                      >
                        <span className="truncate">{item.event.title[language]}</span>
                      </div>
                    );
                  })}

                  {/* Day cells */}
                  <div className="grid grid-cols-7">
                    {week.map((day, dayIndex) => {
                      const todayCell = isToday(day);
                      return (
                        <div
                          key={dayIndex}
                          className={`
                            min-h-[120px] p-2 relative
                            ${isRTL ? 'border-l border-gray-200 dark:border-gray-700 last:border-l-0' : 'border-r border-gray-200 dark:border-gray-700 last:border-r-0'}
                            ${day ? `cursor-pointer transition-colors ${DAY_BG[dayIndex]}` : 'bg-gray-50 dark:bg-gray-800/50'}
                            ${todayCell ? 'ring-2 ring-inset ring-blue-500' : ''}
                          `}
                          onClick={() => day && handleDayClick(day)}
                        >
                          {day && (
                            <div className="h-full flex flex-col">
                              {/* Day number */}
                              <div className="mb-2 flex justify-between items-center">
                                {todayCell ? (
                                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-blue-600 text-white text-lg font-bold shadow">
                                    {day}
                                  </span>
                                ) : (
                                  <span className={`text-lg font-bold ${DAY_TEXT[dayIndex]}`}>
                                    {day}
                                  </span>
                                )}
                                {canEdit && (
                                  <button
                                    onClick={e => { e.stopPropagation(); const d = new Date(currentYear, currentMonth, day); setAddEventDate(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`); }}
                                    className="text-blue-500 hover:text-blue-700 text-base leading-none opacity-0 group-hover:opacity-100 transition-opacity"
                                    title="Add event"
                                  >＋</button>
                                )}
                              </div>

                              {/* Spacer for bars affecting this cell */}
                              {day && getSpacerBarsForCell(day, dayIndex) > 0 && (
                                <div className="lg:hidden" style={{ height: `${12 + getSpacerBarsForCell(day, dayIndex) * 28}px` }} />
                              )}
                              {getBarRowsForCell(dayIndex) > 0 && (
                                <div className="hidden lg:block shrink-0" style={{ height: `${12 + getBarRowsForCell(dayIndex) * 28}px` }} />
                              )}

                              {getJewishTimesForDay(day).map(item => (
                                <div
                                  key={item.id}
                                  className={`text-[10px] sm:text-xs leading-tight mb-1 break-words text-gray-600 dark:text-gray-300 ${item.kind === 'name' ? 'font-semibold' : ''}`}
                                  dir={isRTL ? 'rtl' : 'ltr'}
                                  title={item.time && (JEWISH_TIME_HINT[language] ?? JEWISH_TIME_HINT.en)}
                                >
                                  {getJewishTimeLabel(item, language)}
                                  {item.time && <> <span className="font-semibold whitespace-nowrap" dir="ltr">{item.time}</span></>}
                                  <span className="ms-1 opacity-60">🔒</span>
                                </div>
                              ))}

                              <div className="flex-1 space-y-1 overflow-hidden">
                                {getEventsForDay(day).map(({ event, wideOnly }) => (
                                  <div
                                    key={event.id}
                                    onClick={(e) => handleEventClick(event.id, e)}
                                    className={`group/ev lg:relative text-xs p-1 rounded border cursor-pointer hover:opacity-80 transition-opacity truncate lg:whitespace-normal lg:break-words
                                      ${isHoliday(event) ? `${getHolidayColor(event)} border-transparent font-semibold` : getEventColor(event)}
                                      ${wideOnly ? 'hidden lg:block' : ''}`}
                                    dir={isRTL ? 'rtl' : 'ltr'}
                                    title={event.description?.[language]}
                                  >
                                    <span className="font-medium">{event.startTime}</span>{' '}
                                    <span>{event.title[language]}</span>
                                    {event.private && <span className="ml-1 opacity-60">🔒</span>}
                                    {canEdit && event.createdByRole === 'events_translator' && (
                                      <span className="ml-1 text-xs font-semibold px-1 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">T</span>
                                    )}
                                    {canEdit && event.recurrenceId && (
                                      <span className="ml-1 opacity-40" title="Recurring">🔁</span>
                                    )}
                                    {canEdit && event._db && (
                                      <span className="inline-flex lg:hidden lg:group-hover/ev:inline-flex items-center gap-0.5 opacity-0 group-hover/ev:opacity-100 transition-opacity ml-1 lg:ml-0 lg:absolute lg:top-0.5 lg:end-0.5 lg:rounded lg:bg-white lg:dark:bg-gray-800 lg:text-gray-700 lg:dark:text-gray-200 lg:shadow">
                                        <button
                                          onClick={e => { e.stopPropagation(); setEditEvent(event); }}
                                          className="w-5 h-5 flex items-center justify-center rounded hover:text-blue-600 transition-colors"
                                          title="Edit"
                                        ><Pencil className="w-3 h-3" /></button>
                                        {admin && <button
                                          onClick={async e => {
                                            e.stopPropagation();
                                            if (!confirm('Delete?')) return;
                                            await adminApi.deleteEvent(event.id);
                                            refetch();
                                          }}
                                          className="w-5 h-5 flex items-center justify-center rounded hover:text-red-600 transition-colors"
                                          title="Delete"
                                        ><Trash2 className="w-3 h-3" /></button>}
                                      </span>
                                    )}
                                  </div>
                                ))}
                                {getMoreEventsCount(day) > 0 && (
                                  <div
                                    className={`lg:hidden text-xs text-blue-600 dark:text-blue-400 font-semibold cursor-pointer hover:underline ${isRTL ? 'text-right' : 'text-left'}`}
                                    onClick={(e) => { e.stopPropagation(); setPopupDay(day); }}
                                  >
                                    +{getMoreEventsCount(day)} {language === 'he' ? 'נוספים' : language === 'en' ? 'more' : language === 'ru' ? 'еще' : 'más'}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* What the colors mean */}
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 px-1 text-xs sm:text-sm text-gray-600 dark:text-gray-300">
          {CALENDAR_KINDS.map(kind => (
            <span key={kind} className="inline-flex items-center gap-2">
              <span className={`w-3.5 h-3.5 rounded border shrink-0 ${KIND_COLORS[kind]}`} />
              {KIND_LABELS[kind][language] ?? KIND_LABELS[kind].en}
            </span>
          ))}
        </div>
      </div>

      {addEventDate && (
        <AddEventModal
          date={addEventDate}
          onClose={() => setAddEventDate(null)}
          onSaved={() => { setAddEventDate(null); refetch(); }}
        />
      )}
      {editEvent && (
        <AddEventModal
          event={editEvent}
          onClose={() => setEditEvent(null)}
          onSaved={() => { setEditEvent(null); refetch(); }}
        />
      )}

      {/* Popup for extra events */}
      {popupDay !== null && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30" onClick={() => setPopupDay(null)} />
          <div
            className="fixed z-50 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 max-w-[90vw] bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden"
            dir={isRTL ? 'rtl' : 'ltr'}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
              <span className="font-semibold text-gray-800 dark:text-gray-100">
                {popupDay} {monthNames[currentMonth]} {currentYear}
              </span>
              <button onClick={() => setPopupDay(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {popupEvents.map((event) => (
                <div
                  key={event.id}
                  onClick={(e) => { handleEventClick(event.id, e); setPopupDay(null); }}
                  className={`text-sm px-3 py-2 rounded-lg border cursor-pointer hover:opacity-80 transition-opacity ${getEventColor(event)}`}
                  dir={isRTL ? 'rtl' : 'ltr'}
                  title={event.description?.[language]}
                >
                  {event.startTime && <span className="font-semibold me-2">{event.startTime}</span>}
                  <span>{event.title[language]}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
