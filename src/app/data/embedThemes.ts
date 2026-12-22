import eventThemes from './eventThemes.json';

export interface EmbedTheme {
  id: 'cyan' | 'blue' | 'amber' | 'neutral' | 'dark' | 'oneplace';
  label: string;
  swatch: string;
  /** 'table' (default) is the time / session grid; 'cards' shows one card per activity
      and folds events that fall inside a longer one into its details. */
  layout?: 'table' | 'cards';
}

export const EMBED_THEMES: EmbedTheme[] = [
  { id: 'cyan', label: "Kabbalah L'Am", swatch: '#00b6be', layout: 'cards' },
  { id: 'blue', label: 'Bnei Baruch', swatch: '#1e3a8a', layout: 'cards' },
  { id: 'amber', label: 'Arvut', swatch: '#b45309', layout: 'cards' },
  { id: 'neutral', label: 'Neutral', swatch: '#4b5563', layout: 'cards' },
  { id: 'dark', label: 'Dark', swatch: '#030712', layout: 'cards' },
  { id: 'oneplace', label: 'One Place', swatch: '#f89f0d', layout: 'cards' },
];

export const DEFAULT_EMBED_THEME: EmbedTheme['id'] = 'cyan';

export function isEmbedTheme(value: string | null | undefined): value is EmbedTheme['id'] {
  return !!value && EMBED_THEMES.some(t => t.id === value);
}

export function isCardsTheme(id: EmbedTheme['id']): boolean {
  return EMBED_THEMES.some(t => t.id === id && t.layout === 'cards');
}

/** Theme a convention opens with, on its own page and in the embed. Set in eventThemes.json. */
export function getEventTheme(eventId: string | undefined): EmbedTheme['id'] | undefined {
  const id = eventId ? (eventThemes as Record<string, string>)[eventId] : undefined;
  return isEmbedTheme(id) ? id : undefined;
}
