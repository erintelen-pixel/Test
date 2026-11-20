import { Platform } from 'react-native';

export const Brand = {
  primary: '#0E9F9A',
  primaryDark: '#0B7F7B',
  danger: '#E5484D',
  warning: '#F59E0B',
  success: '#12A150',
  info: '#3B82F6',
};

export const Colors = {
  light: {
    ...Brand,
    text: '#0F1B2D',
    textSecondary: '#5B6677',
    background: '#F4F7F8',
    card: '#FFFFFF',
    border: '#E2E8EC',
    primarySoft: '#E0F4F3',
    dangerSoft: '#FDECEC',
    warningSoft: '#FEF4E2',
    successSoft: '#E5F6EC',
    infoSoft: '#E8F0FE',
    bubbleMine: '#0E9F9A',
    bubbleMineText: '#FFFFFF',
    bubbleOther: '#FFFFFF',
    input: '#FFFFFF',
  },
  dark: {
    ...Brand,
    primary: '#2BC0B9',
    text: '#EAF0F3',
    textSecondary: '#97A3B3',
    background: '#0B1218',
    card: '#141D25',
    border: '#24303B',
    primarySoft: '#123432',
    dangerSoft: '#3A1A1C',
    warningSoft: '#3A2B12',
    successSoft: '#11301E',
    infoSoft: '#16243D',
    bubbleMine: '#0E8C88',
    bubbleMineText: '#FFFFFF',
    bubbleOther: '#1C2731',
    input: '#0F171E',
  },
};

export type Palette = typeof Colors.light;

export const Radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };
export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const MaxContentWidth = 920;

export const Fonts = Platform.select({
  web: { sans: 'Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif' },
  default: { sans: undefined },
});
