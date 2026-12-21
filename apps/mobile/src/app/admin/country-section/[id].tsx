import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { EditScreen, StaffGuard } from '../../../components/admin/EditScreen';
import type { FieldDef } from '../../../components/admin/form';
import { SECTION_LABELS, useCountries } from '../../../lib/countries';
import { LoadingState } from '../../../components/ui';

export default function AdminCountrySectionEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const countries = useCountries();
  if (!countries.length) return <LoadingState />;
  const fields: FieldDef[] = [
    { name: 'country_code', label: 'Страна', type: 'select', required: true, options: countries.map((c) => ({ value: c.code, label: `${c.flag} ${c.ru}` })) },
    { name: 'key', label: 'Раздел', type: 'select', required: true, options: Object.entries(SECTION_LABELS).map(([value, label]) => ({ value, label })), hint: 'Каждый раздел — один раз на страну.' },
    { name: 'title_ru', label: 'Заголовок', type: 'text', required: true },
    { name: 'body_ru', label: 'Текст', type: 'multiline', required: true, hint: 'Каждый пункт — с новой строки, начиная с «• ». Только сведения из официальных источников.' },
    { name: 'sort_order', label: 'Порядок', type: 'number' },
    { name: 'academic_year', label: 'Учебный год', type: 'year' },
  ];
  return (
    <StaffGuard title="Раздел страны">
      <EditScreen
        table="country_sections"
        id={String(id)}
        fields={fields}
        defaults={{ sort_order: 100, status: 'draft', verification_status: 'unverified', academic_year: '2027/2028' }}
        title={(v) => String(v.title_ru || 'Новый раздел')}
      />
    </StaffGuard>
  );
}
