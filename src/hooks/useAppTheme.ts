import { lightTheme, AppTheme } from '@/src/constants/theme';

// Dark mode is hidden for now — always render the light theme.
// darkTheme tokens remain in theme.ts for when it is re-enabled.
export function useAppTheme(): AppTheme {
  return lightTheme;
}
