import { useColorScheme } from 'react-native';
import { useSettingsStore } from '@/src/store/settings';
import { lightTheme, darkTheme, AppTheme } from '@/src/constants/theme';

export function useAppTheme(): AppTheme {
  const systemColorScheme = useColorScheme();
  const { settings } = useSettingsStore();

  const activeThemeMode = settings.theme === 'system' ? systemColorScheme : settings.theme;
  
  return activeThemeMode === 'dark' ? darkTheme : lightTheme;
}
