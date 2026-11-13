import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useCategoriesStore } from '@/src/store/categories';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface CategoryPickerProps {
  selectedCategoryId?: string;
  onSelectCategory: (id: string) => void;
  error?: string;
}

export function CategoryPicker({ selectedCategoryId, onSelectCategory, error }: CategoryPickerProps) {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const { categories, loadCategories } = useCategoriesStore();

  useEffect(() => {
    if (categories.length === 0) {
      loadCategories();
    }
  }, [categories.length, loadCategories]);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Category *</Text>
      <View style={styles.grid}>
        {categories.map((category) => {
          const isSelected = category.id === selectedCategoryId;
          return (
            <TouchableOpacity
              key={category.id}
              style={[
                styles.tile,
                { borderColor: isSelected ? category.color : theme.colors.border },
                isSelected && { backgroundColor: category.color + '15' }
              ]}
              onPress={() => onSelectCategory(category.id)}
            >
              <Text style={styles.icon}>{category.icon}</Text>
              <Text 
                style={[
                  styles.name,
                  isSelected && { color: category.color, fontWeight: '600' }
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {category.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    marginBottom: theme.spacing.xl,
  },
  label: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    justifyContent: 'flex-start',
  },
  tile: {
    width: '23%', // roughly 4 items per row
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.xs,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    backgroundColor: theme.colors.glassStrong,
  },
  icon: {
    fontSize: 24,
    marginBottom: 4,
  },
  name: {
    fontSize: 10,
    color: theme.colors.textSecondary,
    fontWeight: '500',
    textAlign: 'center',
  },
  errorText: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.danger,
    marginTop: theme.spacing.xs,
  },
});
