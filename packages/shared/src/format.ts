import type { Program, VerificationMeta } from './types';

export const UNKNOWN = 'Информация уточняется';

export function formatFee(p: Pick<Program, 'tuition_fee_min_eur' | 'tuition_fee_max_eur'>): string {
  const { tuition_fee_min_eur: min, tuition_fee_max_eur: max } = p;
  const fmt = (n: number) => `${n.toLocaleString('ru-RU').replace(/,/g, ' ')} €`;
  if (min == null && max == null) return UNKNOWN;
  if (min != null && max != null && min !== max) return `${fmt(min)} – ${fmt(max)} в год`;
  return `${fmt((min ?? max) as number)} в год`;
}

export function formatDuration(p: Pick<Program, 'duration_years' | 'ects'>): string {
  const parts: string[] = [];
  if (p.duration_years != null) {
    const y = p.duration_years;
    const word = y % 10 === 1 && y % 100 !== 11 ? 'год' : [2, 3, 4].includes(y % 10) && ![12, 13, 14].includes(y % 100) ? 'года' : 'лет';
    parts.push(`${y} ${word}`);
  }
  if (p.ects != null) parts.push(`${p.ects} ECTS`);
  return parts.length ? parts.join(' · ') : UNKNOWN;
}

export function formatVerifiedAt(meta: VerificationMeta): string {
  if (!meta.verified_at) return 'Дата проверки: не проверялось';
  const d = new Date(meta.verified_at);
  return `Проверено: ${d.toLocaleDateString('ru-RU')}`;
}

/**
 * Дата, введённая человеком: «31.03.2027» или «2027-03-31» → «2027-03-31».
 * Пустая строка → null. Неверная дата → undefined (показать ошибку).
 */
export function parseDateInput(text: string): string | null | undefined {
  const t = text.trim();
  if (!t) return null;
  let y: number, m: number, d: number;
  let r = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(t);
  if (r) {
    d = +r[1]; m = +r[2]; y = +r[3];
  } else if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) {
    y = +r[1]; m = +r[2]; d = +r[3];
  } else return undefined;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return undefined;
  return dt.toISOString().slice(0, 10);
}

/** «2027-03-31» → «31.03.2027». */
export function formatDateRu(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}
