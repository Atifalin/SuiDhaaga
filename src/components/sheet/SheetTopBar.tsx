import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { EXCEL_COLORS, useExcelColors } from '@/src/constants/excelTheme';

interface SheetTopBarProps {
  activeTab: 'sheet' | 'analytics';
  cycleName: string;
  onTabChange: (tab: 'sheet' | 'analytics') => void;
  onOpenQuickAdd: () => void;
  onOpenManage: () => void;
  onNewSheet: () => void;
}

export const SheetTopBar: React.FC<SheetTopBarProps> = ({
  activeTab,
  cycleName,
  onTabChange,
  onOpenQuickAdd,
  onOpenManage,
  onNewSheet,
}) => {
  const C = useExcelColors();
  const styles = getStyles(C);
  return (
    <View style={styles.container}>
      {/* 1. Top Ribbon Header */}
      <View style={styles.topHeader}>
        <View style={styles.titleGroup}>
          <View style={styles.excelIconBadge}>
            <Text style={styles.excelIconText}>X</Text>
          </View>
          <View>
            <Text style={styles.appTitle} numberOfLines={1}>
              Baba's Sheet
            </Text>
            <Text style={styles.cycleSub} numberOfLines={1}>
              {cycleName}
            </Text>
          </View>
        </View>

        <View style={styles.headerRightActions}>
          <TouchableOpacity style={styles.manageBtn} onPress={onNewSheet} activeOpacity={0.8}>
            <Text style={styles.manageBtnText}>+ Sheet</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.manageBtn} onPress={onOpenManage} activeOpacity={0.8}>
            <Text style={styles.manageBtnText}>Cycle</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.quickAddBtn} onPress={onOpenQuickAdd} activeOpacity={0.85}>
            <Text style={styles.quickAddBtnText}>+ Quick Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Ribbon Tabs Navigation */}
      <View style={styles.ribbonTabs}>
        <TouchableOpacity
          style={[styles.ribbonTab, activeTab === 'sheet' && styles.ribbonTabActive]}
          onPress={() => onTabChange('sheet')}
        >
          <Text style={[styles.ribbonTabText, activeTab === 'sheet' && styles.ribbonTabTextActive]}>
            Grid Sheet
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.ribbonTab, activeTab === 'analytics' && styles.ribbonTabActive]}
          onPress={() => onTabChange('analytics')}
        >
          <Text style={[styles.ribbonTabText, activeTab === 'analytics' && styles.ribbonTabTextActive]}>
            Analytics
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const getStyles = (C: typeof EXCEL_COLORS) => StyleSheet.create({
  container: {
    backgroundColor: C.topBarHeaderBg,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  excelIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#0D5C30',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#27AE60',
  },
  excelIconText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  appTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  cycleSub: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 1,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  manageBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  manageBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  quickAddBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  quickAddBtnText: {
    color: C.topBarHeaderBg,
    fontSize: 11,
    fontWeight: '800',
  },
  ribbonTabs: {
    flexDirection: 'row',
    backgroundColor: '#0E6B37',
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#094B26',
  },
  ribbonTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  ribbonTabActive: {
    borderBottomColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  ribbonTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.75)',
  },
  ribbonTabTextActive: {
    color: '#FFFFFF',
  },
});
