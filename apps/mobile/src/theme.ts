import { Platform } from 'react-native';

/**
 * Дизайн-система UNIGO. Палитра из ТЗ:
 * Deep Navy #192746 · Turquoise #4CB0C9 · Soft Cyan #E0F4F7 · Emerald #51BF9C ·
 * Background #F5F7FA · White · Muted #65728A · Premium Gold #E8B85A.
 * Контраст (WCAG 2.2 AA): белый текст — только на Navy; текст/ссылки акцентом — тёмный бирюзовый #1F7A92.
 * Имена токенов сохранены, чтобы все экраны получили стиль без переписывания.
 */
export const colors = {
  navy: '#192746',
  turquoise: '#4CB0C9',
  gold: '#E8B85A',
  goldSoft: '#FBF3E2',

  /** Акцент бренда (иконки, плашки, индикаторы). */
  primary: '#4CB0C9',
  /** Акцент для текста и ссылок — читается на белом (контраст ≥ 4.5:1). */
  primaryDark: '#1F7A92',
  primarySoft: '#E0F4F7',
  /** Ссылки, иконки действий. */
  secondary: '#1F7A92',
  secondarySoft: '#E0F4F7',

  background: '#FFFFFF',
  /** Фон экранов. */
  surface: '#F5F7FA',
  /** Заливка полей и неактивных элементов. */
  chip: '#EEF2F6',
  border: '#E6EAF0',
  text: '#192746',
  textMuted: '#65728A',
  textOnPrimary: '#FFFFFF',

  success: '#51BF9C',
  successSoft: '#E6F6F0',
  successText: '#1E7A5C',
  warning: '#E8B85A',
  warningSoft: '#FBF3E2',
  warningText: '#8A5F10',
  danger: '#E5484D',
  dangerSoft: '#FDEDEE',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 } as const;

/** Шрифт Manrope (загружается в корневом макете); на Android жирность задаётся отдельным начертанием. */
export const fonts = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extrabold: 'Manrope_800ExtraBold',
} as const;

export const font = {
  h1: { fontFamily: fonts.extrabold, fontSize: 30, fontWeight: '800' as const, lineHeight: 36, letterSpacing: -0.6 },
  h2: { fontFamily: fonts.bold, fontSize: 22, fontWeight: '700' as const, lineHeight: 28, letterSpacing: -0.3 },
  h3: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '700' as const, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.regular, fontSize: 16, fontWeight: '400' as const, lineHeight: 22 },
  bodyBold: { fontFamily: fonts.semibold, fontSize: 16, fontWeight: '600' as const, lineHeight: 22 },
  small: { fontFamily: fonts.regular, fontSize: 14, fontWeight: '400' as const, lineHeight: 19 },
  caption: { fontFamily: fonts.bold, fontSize: 12, fontWeight: '700' as const, lineHeight: 16, letterSpacing: 0.6 },
};

/** Минимальная зона нажатия по рекомендациям Apple/Google. */
export const HIT = 44;

/** Едва заметная тень карточек. */
export const shadow = Platform.select({
  web: { boxShadow: '0 1px 2px rgba(25, 39, 70, 0.04), 0 4px 16px rgba(25, 39, 70, 0.05)' } as object,
  default: {
    shadowColor: '#192746',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
});
