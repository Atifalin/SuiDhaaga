import * as Haptics from 'expo-haptics';

export const safeHapticSelection = () => {
  try {
    Haptics.selectionAsync().catch(() => {});
  } catch {}
};

export const safeHapticImpact = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
  try {
    Haptics.impactAsync(style).catch(() => {});
  } catch {}
};

export const safeHapticNotification = (type: Haptics.NotificationFeedbackType = Haptics.NotificationFeedbackType.Success) => {
  try {
    Haptics.notificationAsync(type).catch(() => {});
  } catch {}
};
