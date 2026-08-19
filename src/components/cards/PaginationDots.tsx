import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface PaginationDotsProps {
  count: number;
  scrollX: SharedValue<number>;
  itemWidth: number;
  onDotPress?: (index: number) => void;
}

interface DotItemProps {
  index: number;
  scrollX: SharedValue<number>;
  itemWidth: number;
  styles: ReturnType<typeof getStyles>;
}

function DotItem({ index, scrollX, itemWidth, styles }: DotItemProps) {
  const dotStyle = useAnimatedStyle(() => {
    const inputRange = [
      (index - 1) * itemWidth,
      index * itemWidth,
      (index + 1) * itemWidth,
    ];

    const opacity = interpolate(
      scrollX.value,
      inputRange,
      [0.3, 1, 0.3],
      Extrapolation.CLAMP
    );

    const scale = interpolate(
      scrollX.value,
      inputRange,
      [0.8, 1.2, 0.8],
      Extrapolation.CLAMP
    );

    const width = interpolate(
      scrollX.value,
      inputRange,
      [8, 20, 8],
      Extrapolation.CLAMP
    );

    return {
      opacity,
      transform: [{ scale }],
      width,
    };
  });

  return <Animated.View style={[styles.dot, dotStyle]} />;
}

export function PaginationDots({ count, scrollX, itemWidth, onDotPress }: PaginationDotsProps) {
  const theme = useAppTheme();
  const styles = getStyles(theme);

  if (count <= 1) return null;

  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, index) => (
        <TouchableOpacity
          key={index}
          onPress={() => onDotPress?.(index)}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          activeOpacity={0.7}
        >
          <DotItem
            index={index}
            scrollX={scrollX}
            itemWidth={itemWidth}
            styles={styles}
          />
        </TouchableOpacity>
      ))}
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
