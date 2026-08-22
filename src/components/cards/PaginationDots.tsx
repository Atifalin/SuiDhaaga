import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface PaginationDotsProps {
  count: number;
  currentIndex: number;
  onDotPress?: (index: number) => void;
}

export function PaginationDots({ count, currentIndex, onDotPress }: PaginationDotsProps) {
  const theme = useAppTheme();
  const styles = getStyles(theme);

  if (count <= 1) return null;

  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, index) => {
        const isActive = index === currentIndex;
        return (
          <TouchableOpacity
            key={index}
            onPress={() => onDotPress?.(index)}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            activeOpacity={0.7}
          >
            <View
              style={[
                styles.dot,
                {
                  opacity: isActive ? 1 : 0.3,
                  transform: [{ scale: isActive ? 1.2 : 0.8 }],
                  width: isActive ? 20 : 8,
                }
              ]}
            />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 20,
    marginTop: theme.spacing.md,
  },
  dot: {
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
    marginHorizontal: 4,
  },
});
