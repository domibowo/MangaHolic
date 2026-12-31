import { useEffect } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { useSelector } from 'react-redux';

import type { RootState } from '../store';

/** Tema yang berlaku: pilihan user, atau tema HP kalau pilihannya `system`. */
export function useAppScheme(): 'light' | 'dark' {
  const preference = useSelector((state: RootState) => state.settings.theme);
  const systemScheme = useColorScheme();

  useEffect(() => {
    // Keyboard, dialog, dan komponen bawaan lain ikut pilihan yang sama.
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  }, [preference]);

  if (preference !== 'system') {
    return preference;
  }
  return systemScheme === 'dark' ? 'dark' : 'light';
}
