import { useEffect, useState } from 'react';
import { COUNTRIES, type CountryInfo, type VerificationMeta } from '@uniitalia/shared';
import { supabase } from './supabase';

export interface CountryRow extends CountryInfo {
  catalog_ready: boolean;
  summary_ru: string | null;
}

export interface CountrySection extends VerificationMeta {
  id: string;
  key: string;
  title_ru: string;
  body_ru: string;
  sort_order: number;
  extra_urls: string[];
}

/** Названия разделов страницы страны (ТЗ, п. 3). */
export const SECTION_LABELS: Record<string, string> = {
  overview: 'Общая информация об образовании',
  universities: 'Университеты',
  admission: 'Правила поступления',
  prior_education: 'Требования к предыдущему образованию',
  language: 'Языковые требования',
  exams: 'Вступительные экзамены',
  tuition: 'Стоимость обучения',
  living_costs: 'Стоимость проживания',
  scholarships: 'Стипендии',
  visa: 'Визовые требования',
  documents: 'Документы',
  calendar: 'Академический календарь',
  sources: 'Официальные источники информации',
  degree_bachelor: 'Поступление: бакалавриат',
  degree_master: 'Поступление: магистратура',
  degree_phd: 'Поступление: PhD',
};

/** Порядок и иконки разделов страницы страны. */
export const SECTION_ORDER: { key: string; icon: string }[] = [
  { key: 'overview', icon: 'globe-outline' },
  { key: 'universities', icon: 'business-outline' },
  { key: 'admission', icon: 'reader-outline' },
  { key: 'prior_education', icon: 'school-outline' },
  { key: 'language', icon: 'language-outline' },
  { key: 'exams', icon: 'create-outline' },
  { key: 'tuition', icon: 'card-outline' },
  { key: 'living_costs', icon: 'home-outline' },
  { key: 'scholarships', icon: 'ribbon-outline' },
  { key: 'visa', icon: 'airplane-outline' },
  { key: 'documents', icon: 'document-text-outline' },
  { key: 'calendar', icon: 'calendar-outline' },
  { key: 'sources', icon: 'link-outline' },
  { key: 'degree_bachelor', icon: 'school-outline' },
  { key: 'degree_master', icon: 'school-outline' },
  { key: 'degree_phd', icon: 'flask-outline' },
];

const fallback: CountryRow[] = COUNTRIES.map((c) => ({ ...c, catalog_ready: c.status === 'active', summary_ru: null }));
let cache: CountryRow[] | null = null;

async function loadCountries(): Promise<CountryRow[]> {
  if (cache) return cache;
  if (!supabase) return fallback;
  const { data, error } = await supabase
    .from('countries')
    .select('code, name_ru, name_en, flag, catalog_ready, summary_ru')
    .eq('status', 'published')
    .order('sort_order');
  if (error || !data?.length) return fallback;
  cache = data.map((r) => ({
    code: r.code as string,
    ru: r.name_ru as string,
    en: r.name_en as string,
    flag: (r.flag as string | null) ?? '🏳️',
    status: r.catalog_ready ? 'active' : 'soon',
    catalog_ready: !!r.catalog_ready,
    summary_ru: (r.summary_ru as string | null) ?? null,
  }));
  return cache;
}

/** Страны из базы (резерв — встроенный список, чтобы главная не была пустой без сети). */
export function useCountries(): CountryRow[] {
  const [list, setList] = useState<CountryRow[]>(cache ?? fallback);
  useEffect(() => {
    loadCountries().then(setList);
  }, []);
  return list;
}

/** Опубликованные разделы страницы страны. null — загрузка. */
export function useCountrySections(code: string): CountrySection[] | null {
  const [rows, setRows] = useState<CountrySection[] | null>(supabase ? null : []);
  useEffect(() => {
    if (!supabase) return;
    supabase
      .from('country_sections')
      .select('id, key, title_ru, body_ru, sort_order, extra_urls, academic_year, source_url, verified_at, verification_status')
      .eq('country_code', code.toUpperCase())
      .eq('status', 'published')
      .order('sort_order')
      .then(({ data }) => setRows((data ?? []) as CountrySection[]));
  }, [code]);
  return rows;
}
