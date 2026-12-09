import { Platform } from 'react-native';

export const Brand = {
  primary: '#0B84F3',
  danger: '#DC2626',
  success: '#16A34A',
  warning: '#D97706',
};

export const Colors = {
  light: {
    ...Brand,
    text: '#0F172A',
    textSecondary: '#64748B',
    background: '#F3F5F7',
    card: '#FFFFFF',
    border: '#E2E8F0',
    primarySoft: '#E0EFFF',
    dangerSoft: '#FDECEC',
    input: '#FFFFFF',
  },
  dark: {
    ...Brand,
    primary: '#3AA0FF',
    text: '#E5EDF5',
    textSecondary: '#93A3B5',
    background: '#0B1016',
    card: '#141B23',
    border: '#253141',
    primarySoft: '#12304D',
    dangerSoft: '#3A1A1C',
    input: '#0F151C',
  },
};

export type Palette = typeof Colors.light;

export const Radius = { sm: 8, md: 12, lg: 16 };
export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const MaxContentWidth = 860;

export const Fonts = Platform.select({
  web: { sans: '-apple-system, BlinkMacSystemFont, Inter, Segoe UI, Roboto, sans-serif' },
  default: { sans: undefined },
});
