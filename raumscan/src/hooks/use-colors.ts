import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

export function useColors() {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
