import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useAppTheme } from '@/src/hooks/useAppTheme';

// Soft ambient blobs behind screen content. Static and cheap.
export function Backdrop() {
  const theme = useAppTheme();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }]} pointerEvents="none">
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="blobA" cx="0.85" cy="0.08" r="0.55">
            <Stop offset="0" stopColor={theme.colors.blobA} stopOpacity={theme.isDark ? 0.55 : 0.6} />
            <Stop offset="1" stopColor={theme.colors.blobA} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="blobB" cx="0.1" cy="0.75" r="0.6">
            <Stop offset="0" stopColor={theme.colors.blobB} stopOpacity={theme.isDark ? 0.5 : 0.55} />
            <Stop offset="1" stopColor={theme.colors.blobB} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#blobA)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#blobB)" />
      </Svg>
    </View>
  );
}
