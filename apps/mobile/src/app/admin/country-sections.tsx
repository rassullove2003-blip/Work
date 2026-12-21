import React from 'react';
import { AdminList } from '../../components/admin/AdminList';
import { StaffGuard } from '../../components/admin/EditScreen';
import { SECTION_LABELS } from '../../lib/countries';

export default function AdminCountrySections() {
  return (
    <StaffGuard title="Страны: разделы">
      <AdminList
        title="Страны: разделы"
        table="country_sections"
        select="id, country_code, key, title_ru, sort_order, status, verification_status"
        order="country_code"
        searchText={(r) => `${r.country_code} ${r.title_ru} ${SECTION_LABELS[String(r.key)] ?? ''}`}
        renderTitle={(r) => `${r.country_code} · ${r.title_ru}`}
        renderSubtitle={(r) => SECTION_LABELS[String(r.key)] ?? String(r.key)}
        itemPath="/admin/country-section/[id]"
        newLabel="Добавить раздел страны"
      />
    </StaffGuard>
  );
}
