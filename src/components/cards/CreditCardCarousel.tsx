import React, { useRef, useEffect } from 'react';
import { View, StyleSheet, Dimensions, TouchableOpacity, FlatList } from 'react-native';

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
  const flatListRef = useRef<any>(null);
  const [currentIndex, setCurrentIndex] = React.useState(initialIndex);

  useEffect(() => {
    if (
      typeof selectedIndex === 'number' &&
      selectedIndex >= 0 &&
      selectedIndex < cards.length
    ) {
      setCurrentIndex(selectedIndex);
      try {
        flatListRef.current?.scrollToIndex({ index: selectedIndex, animated: true });
      } catch (e) {
        flatListRef.current?.scrollToOffset({
          offset: selectedIndex * SNAP_INTERVAL,
          animated: true,
        });
      }
    }
  }, [selectedIndex, cards.length]);

  const handleDotPress = (index: number) => {
    setCurrentIndex(index);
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
        <View style={styles.itemContainer}>
          <CreditCard3D card={item} width={CARD_WIDTH} />
        </View>
      </TouchableOpacity>
    );
  };

  if (!cards || cards.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <FlatList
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
        onMomentumScrollEnd={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / SNAP_INTERVAL);
          if (index >= 0 && index < cards.length) {
            setCurrentIndex(index);
            if (onCardIndexChange) {
              onCardIndexChange(index);
            }
          }
        }}
      />
      <PaginationDots 
        count={cards.length} 
        currentIndex={currentIndex} 
        onDotPress={handleDotPress}
      />
    </View>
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
