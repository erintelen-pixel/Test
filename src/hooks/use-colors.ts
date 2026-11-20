import { useColorScheme, useWindowDimensions } from 'react-native';

import { Colors } from '@/constants/theme';

export function useColors() {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

/** Tablet / Desktop-Browser: Navigation als Seitenleiste. */
export function useIsWide() {
  return useWindowDimensions().width >= 900;
}
