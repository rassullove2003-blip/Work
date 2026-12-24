/**
 * Страны UNIGO. Этап 1: список для главной и страниц стран.
 * active — данные загружены и проверяются; soon — раздел готовится (данные добавляются
 * только из официальных источников, на этапе 2 список переедет в таблицу countries).
 */
export interface CountryInfo {
  code: string; // ISO 3166-1 alpha-2
  ru: string;
  en: string;
  flag: string;
  status: 'active' | 'soon';
}

export const COUNTRIES: CountryInfo[] = [
  { code: 'IT', ru: 'Италия', en: 'Italy', flag: '🇮🇹', status: 'active' },
  { code: 'FR', ru: 'Франция', en: 'France', flag: '🇫🇷', status: 'soon' },
  { code: 'DE', ru: 'Германия', en: 'Germany', flag: '🇩🇪', status: 'soon' },
  { code: 'HU', ru: 'Венгрия', en: 'Hungary', flag: '🇭🇺', status: 'soon' },
  { code: 'CZ', ru: 'Чехия', en: 'Czech Republic', flag: '🇨🇿', status: 'soon' },
  { code: 'ES', ru: 'Испания', en: 'Spain', flag: '🇪🇸', status: 'soon' },
  { code: 'PT', ru: 'Португалия', en: 'Portugal', flag: '🇵🇹', status: 'soon' },
  { code: 'LV', ru: 'Латвия', en: 'Latvia', flag: '🇱🇻', status: 'soon' },
  { code: 'LT', ru: 'Литва', en: 'Lithuania', flag: '🇱🇹', status: 'soon' },
  { code: 'PL', ru: 'Польша', en: 'Poland', flag: '🇵🇱', status: 'soon' },
];

export function countryByCode(code: string): CountryInfo | undefined {
  return COUNTRIES.find((c) => c.code === code.toUpperCase());
}

/** Подпись места для карточки стипендии: регион Италии или страна с флагом. */
export function scholarshipPlace(s: { country_code?: string; region: string }, regionRu: (id: string) => string): string {
  const code = (s.country_code ?? 'IT').toUpperCase();
  if (code === 'IT' && s.region !== 'national') return regionRu(s.region);
  const c = countryByCode(code);
  return c ? `${c.flag} ${c.ru}` : code;
}
