import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ui';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useCategoriesStore } from '@/src/store/categories';
import { useTransactionsStore } from '@/src/store/transactions';
import { getDatabase } from '@/src/database/database';
import * as transactionsQueries from '@/src/database/queries/transactions';

export default function CategoriesScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { categories, loadCategories, addCategory, updateCategory, removeCategory } = useCategoriesStore();
  const { loadTransactions } = useTransactionsStore();
  
  const [isAdding, setIsAdding] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('📦');
  const [newCatColor, setNewCatColor] = useState(theme.colors.primary);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const handleAdd = async () => {
    if (!newCatName.trim()) {
      Alert.alert('Error', 'Please enter a category name.');
      return;
    }
    
    try {
      await addCategory({
        name: newCatName.trim(),
        icon: newCatIcon,
        color: newCatColor,
        isDefault: false,
      });
      setIsAdding(false);
      setNewCatName('');
      setNewCatIcon('📦');
    } catch (error) {
      console.error(error);
      Alert.alert('Error', 'Failed to add category.');
    }
  };

  const handleDelete = async (id: string, isDefault: boolean) => {
    if (isDefault) {
      Alert.alert('Not allowed', 'Default categories cannot be deleted.');
      return;
    }
    
    // Check if category is used
    try {
      const db = await getDatabase();
      const count = await transactionsQueries.getTransactionCountForCategory(db, id);
      
      if (count > 0) {
        Alert.alert('Cannot Delete', `This category is used by ${count} transaction(s). Please reassign them first.`);
        return;
      }

      Alert.alert('Delete Category', 'Are you sure?', [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            await removeCategory(id);
          }
        }
      ]);
    } catch (error) {
      console.error(error);
      Alert.alert('Error', 'Failed to check category usage.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScreenHeader title="Categories" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {isAdding ? (
          <Animated.View entering={FadeInDown.duration(300)} style={styles.addForm}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Subscriptions"
                placeholderTextColor={theme.colors.textTertiary}
                value={newCatName}
                onChangeText={setNewCatName}
                autoFocus
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Emoji Icon *</Text>
              <TextInput
                style={styles.input}
                placeholder="📦"
                placeholderTextColor={theme.colors.textTertiary}
                value={newCatIcon}
                onChangeText={(t) => setNewCatIcon(t.substring(0, 2))}
              />
            </View>
            <View style={styles.addFormActions}>
              <TouchableOpacity style={styles.cancelButton} onPress={() => setIsAdding(false)}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveButton} onPress={handleAdd}>
                <Text style={styles.saveButtonText}>Save</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        ) : (
          <TouchableOpacity 
            style={styles.addTrigger}
            onPress={() => setIsAdding(true)}
          >
            <Text style={styles.addTriggerIcon}>+</Text>
            <Text style={styles.addTriggerText}>Add Custom Category</Text>
          </TouchableOpacity>
        )}

        <View style={styles.list}>
          {categories.map((cat, index) => (
            <Animated.View 
              key={cat.id} 
              entering={FadeInDown.delay(index * 50).duration(300)}
              style={styles.categoryRow}
            >
              <View style={[styles.iconContainer, { backgroundColor: cat.color + '15' }]}>
                <Text style={styles.icon}>{cat.icon}</Text>
              </View>
              <View style={styles.nameContainer}>
                <Text style={styles.name}>{cat.name}</Text>
                {cat.isDefault && <Text style={styles.defaultBadge}>Default</Text>}
              </View>
              {!cat.isDefault && (
                <TouchableOpacity onPress={() => handleDelete(cat.id, cat.isDefault)}>
                  <Text style={styles.deleteIcon}>🗑️</Text>
                </TouchableOpacity>
              )}
            </Animated.View>
          ))}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing['2xl'],
    paddingBottom: 40 + insets.bottom,
  },
  addTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary + '10',
    padding: theme.spacing.lg,
    borderRadius: theme.radii.xl,
    marginBottom: theme.spacing['2xl'],
    borderWidth: 1,
    borderColor: theme.colors.primary + '30',
    borderStyle: 'dashed',
  },
  addTriggerIcon: {
    fontSize: 24,
    color: theme.colors.primary,
    marginRight: theme.spacing.md,
  },
  addTriggerText: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.primary,
  },
  addForm: {
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.xl,
    borderRadius: theme.radii.xl,
    marginBottom: theme.spacing['2xl'],
    ...theme.shadows.sm,
  },
  inputGroup: {
    marginBottom: theme.spacing.lg,
  },
  label: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
  },
  input: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  addFormActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: theme.spacing.md,
  },
  cancelButton: {
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
  },
  cancelButtonText: {
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },
  saveButton: {
    backgroundColor: theme.colors.primary,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
    borderRadius: theme.radii.lg,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  list: {
    gap: theme.spacing.md,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.xl,
    ...theme.shadows.sm,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  icon: {
    fontSize: 20,
  },
  nameContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  name: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.text,
  },
  defaultBadge: {
    fontSize: 10,
    backgroundColor: theme.colors.border,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
  },
  deleteIcon: {
    fontSize: 18,
    padding: theme.spacing.sm,
  }
});
