import React from 'react';
import { View, Text, Modal, Pressable, StyleSheet, ScrollView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.isDark ? 'rgba(0,0,0,0.5)' : 'rgba(26,24,20,0.25)' }]} />
      </Pressable>
      <View style={styles.sheetContainer} pointerEvents="box-none">
        <View
          style={[
            styles.sheet,
            {
              borderColor: theme.colors.glassBorder,
              borderRadius: theme.radii['2xl'],
              paddingBottom: insets.bottom + theme.spacing.lg,
              overflow: 'hidden',
            },
          ]}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.isDark ? 'rgba(23,23,20,0.92)' : 'rgba(251,250,247,0.92)' }]} />
          <View style={[styles.grabber, { backgroundColor: theme.colors.textTertiary }]} />
          {title ? (
            <Text
              style={{
                color: theme.colors.text,
                fontSize: theme.typography.sizes.lg,
                fontFamily: theme.fonts.semibold,
                paddingHorizontal: theme.spacing['2xl'],
                marginBottom: theme.spacing.sm,
              }}
            >
              {title}
            </Text>
          ) : null}
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: theme.spacing.sm }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 8,
    paddingBottom: Platform.OS === 'android' ? 8 : 0,
  },
  sheet: {
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 0,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
    opacity: 0.5,
  },
});
