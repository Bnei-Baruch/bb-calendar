import keycloak from '../../keycloak';
import type { Language } from '../utils/i18n';

type TimeKind =
  | 'shabbatIn' | 'holidayIn' | 'shabbatHolidayIn' | 'shabbatOutHolidayIn'
  | 'shabbatOut' | 'holidayOut' | 'shabbatHolidayOut' | 'fastIn' | 'fastOut';

/** A Shabbat, holiday or fast entry from /api/jewish-times. Israel time, whatever zone the site shows. */
export interface JewishTime {
  id: string;
  date: string;
  kind: TimeKind | 'name';
  time?: string;
  name?: { he: string; en: string };
  /** The word that marks this holiday in a Hebrew title */
  family?: string;
}

/** The server decides who gets them; anyone else receives an empty list. */
export async function fetchJewishTimes(year: number): Promise<JewishTime[]> {
  try {
    if (keycloak.authenticated) await keycloak.updateToken(30);
    if (!keycloak.token) return [];
    const res = await fetch(`/api/jewish-times/${year}`, { headers: { Authorization: `Bearer ${keycloak.token}` } });
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

const LABELS: Record<TimeKind, Record<string, string>> = {
  shabbatIn: {
    he: 'כניסת שבת', en: 'Shabbat begins', ru: 'Начало Шаббата', es: 'Entrada de Shabat', de: 'Beginn des Schabbat', it: 'Inizio Shabbat',
    fr: 'Entrée du Chabbat', pt: 'Início do Shabat', uk: 'Початок Шабату', tr: 'Şabat başlangıcı', bg: 'Начало на Шабат',
  },
  holidayIn: {
    he: 'כניסת חג', en: 'Holiday begins', ru: 'Начало праздника', es: 'Inicio de la fiesta', de: 'Beginn des Feiertags', it: 'Inizio della festa',
    fr: 'Début de la fête', pt: 'Início da festa', uk: 'Початок свята', tr: 'Bayram başlangıcı', bg: 'Начало на празника',
  },
  shabbatHolidayIn: {
    he: 'כניסת שבת וחג', en: 'Shabbat and holiday begin', ru: 'Начало Шаббата и праздника', es: 'Entrada de Shabat y fiesta', de: 'Beginn von Schabbat und Feiertag', it: 'Inizio di Shabbat e festa',
    fr: 'Entrée du Chabbat et de la fête', pt: 'Início do Shabat e da festa', uk: 'Початок Шабату і свята', tr: 'Şabat ve bayram başlangıcı', bg: 'Начало на Шабат и празника',
  },
  shabbatOutHolidayIn: {
    he: 'יציאת שבת וכניסת חג', en: 'Shabbat ends, holiday begins', ru: 'Конец Шаббата, начало праздника', es: 'Salida de Shabat, inicio de la fiesta', de: 'Schabbat endet, Feiertag beginnt', it: 'Fine Shabbat, inizio della festa',
    fr: 'Sortie du Chabbat, début de la fête', pt: 'Fim do Shabat, início da festa', uk: 'Кінець Шабату, початок свята', tr: 'Şabat biter, bayram başlar', bg: 'Край на Шабат, начало на празника',
  },
  shabbatOut: {
    he: 'יציאת שבת', en: 'Shabbat ends', ru: 'Конец Шаббата', es: 'Salida de Shabat', de: 'Ende des Schabbat', it: 'Fine Shabbat',
    fr: 'Sortie du Chabbat', pt: 'Fim do Shabat', uk: 'Кінець Шабату', tr: 'Şabat bitişi', bg: 'Край на Шабат',
  },
  holidayOut: {
    he: 'יציאת חג', en: 'Holiday ends', ru: 'Конец праздника', es: 'Fin de la fiesta', de: 'Ende des Feiertags', it: 'Fine della festa',
    fr: 'Fin de la fête', pt: 'Fim da festa', uk: 'Кінець свята', tr: 'Bayram bitişi', bg: 'Край на празника',
  },
  shabbatHolidayOut: {
    he: 'יציאת שבת וחג', en: 'Shabbat and holiday end', ru: 'Конец Шаббата и праздника', es: 'Salida de Shabat y fiesta', de: 'Ende von Schabbat und Feiertag', it: 'Fine di Shabbat e festa',
    fr: 'Sortie du Chabbat et de la fête', pt: 'Fim do Shabat e da festa', uk: 'Кінець Шабату і свята', tr: 'Şabat ve bayram bitişi', bg: 'Край на Шабат и празника',
  },
  fastIn: {
    he: 'כניסת הצום', en: 'Fast begins', ru: 'Начало поста', es: 'Inicio del ayuno', de: 'Fastenbeginn', it: 'Inizio del digiuno',
    fr: 'Début du jeûne', pt: 'Início do jejum', uk: 'Початок посту', tr: 'Oruç başlangıcı', bg: 'Начало на поста',
  },
  fastOut: {
    he: 'צאת הצום', en: 'Fast ends', ru: 'Конец поста', es: 'Fin del ayuno', de: 'Fastenende', it: 'Fine del digiuno',
    fr: 'Fin du jeûne', pt: 'Fim do jejum', uk: 'Кінець посту', tr: 'Oruç bitişi', bg: 'Край на поста',
  },
};

export const JEWISH_TIME_HINT: Record<string, string> = {
  he: 'לפי פתח תקווה, שעון ישראל', en: 'For Petah Tikva, Israel time', ru: 'Для Петах-Тиквы, время Израиля',
};

export function getJewishTimeLabel(item: JewishTime, language: Language): string {
  if (item.kind === 'name') return (language === 'he' ? item.name?.he : item.name?.en) ?? '';
  return LABELS[item.kind][language] ?? LABELS[item.kind].en;
}
