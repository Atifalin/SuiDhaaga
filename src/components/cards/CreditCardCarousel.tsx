import React, { useRef, useEffect } from 'react';
import { View, StyleSheet, Dimensions, TouchableOpacity } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedScrollHandler,
  interpolate,
  Extrapolation,
  useAnimatedStyle,
  SharedValue,
} from 'react-native-reanimated';

import { Card } from '@/src/types';
import { CreditCard3D } from './CreditCard3D';
import { PaginationDots } from './PaginationDots';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const ITEM_WIDTH = Math.min(SCREEN_WIDTH * 0.88, 380);
const CARD_WIDTH = Math.min(SCREEN_WIDTH * 0.84, 350); 
const SNAP_INTERVAL = ITEM_WIDTH;

interface CreditCardCarouselProps {
  cards: Card[];
  onCardPress?: (card: Card) => void;
  onCardIndexChange?: (index: number) => void;
  initialIndex?: number;
  selectedIndex?: number;
}

export function CreditCardCarousel({
  cards,
  onCardPress,
  onCardIndexChange,
  initialIndex = 0,
  selectedIndex,
}: CreditCardCarouselProps) {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const scrollX = useSharedValue(initialIndex * SNAP_INTERVAL);
  const flatListRef = useRef<any>(null);

  // Sync scroll when selectedIndex is controlled externally
  useEffect(() => {
    if (
      typeof selectedIndex === 'number' &&
      selectedIndex >= 0 &&
      selectedIndex < cards.length
    ) {
      try {
        flatListRef.current?.scrollToIndex({ index: selectedIndex, animated: true });
      } catch (e) {
        // Fallback for edge cases during initial layout
        flatListRef.current?.scrollToOffset({
          offset: selectedIndex * SNAP_INTERVAL,
          animated: true,
        });
      }
    }
  }, [selectedIndex, cards.length]);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  const handleDotPress = (index: number) => {
    onCardIndexChange?.(index);
    try {
      flatListRef.current?.scrollToIndex({ index, animated: true });
    } catch (e) {
      flatListRef.current?.scrollToOffset({
        offset: index * SNAP_INTERVAL,
        animated: true,
      });
    }
  };

  const renderItem = ({ item, index }: { item: Card; index: number }) => {
    return (
      <TouchableOpacity
        activeOpacity={onCardPress ? 0.9 : 1}
        onPress={() => onCardPress?.(item)}
      >
        <CarouselItem card={item} index={index} scrollX={scrollX} />
      </TouchableOpacity>
    );
  };

  if (!cards || cards.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Animated.FlatList
        ref={flatListRef}
        data={cards}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={SNAP_INTERVAL}
        decelerationRate="fast"
        contentContainerStyle={styles.flatListContent}
        initialScrollIndex={initialIndex}
        getItemLayout={(data, index) => ({
          length: SNAP_INTERVAL,
          offset: SNAP_INTERVAL * index,
          index,
        })}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / SNAP_INTERVAL);
          if (index >= 0 && index < cards.length && onCardIndexChange) {
            onCardIndexChange(index);
          }
        }}
      />
      <PaginationDots 
        count={cards.length} 
        scrollX={scrollX} 
        itemWidth={SNAP_INTERVAL}
        onDotPress={handleDotPress}
      />
    </View>
  );
}

// Separate component for the animated item to use hooks cleanly
function CarouselItem({ card, index, scrollX }: { card: Card; index: number; scrollX: SharedValue<number> }) {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const inputRange = [
    (index - 1) * SNAP_INTERVAL,
    index * SNAP_INTERVAL,
    (index + 1) * SNAP_INTERVAL,
  ];

  const animatedStyle = useAnimatedStyle(() => {
    const scale = interpolate(
      scrollX.value,
      inputRange,
      [0.9, 1, 0.9],
      Extrapolation.CLAMP
    );
    
    const opacity = interpolate(
      scrollX.value,
      inputRange,
      [0.6, 1, 0.6],
      Extrapolation.CLAMP
    );

    return {
      transform: [{ scale }],
      opacity,
    };
  });

  return (
    <Animated.View style={[styles.itemContainer, animatedStyle]}>
      <CreditCard3D card={card} width={CARD_WIDTH} />
    </Animated.View>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: theme.spacing.lg,
  },
  flatListContent: {
    paddingHorizontal: (SCREEN_WIDTH - ITEM_WIDTH) / 2,
  },
  itemContainer: {
    width: ITEM_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
