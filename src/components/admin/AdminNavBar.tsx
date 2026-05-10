import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AdminColors, AdminRadii } from '../../styles/adminTheme';
import { FontSize, FontWeight } from '../../styles/typography';
import { lightHaptic } from '../../utils/haptics';

const ADMIN_TABS = [
  {
    href: '/admin/dashboard',
    label: 'Dashboard',
    icon: 'speedometer-outline',
    activeOn: ['/admin/dashboard'],
  },
  {
    href: '/admin/reports',
    label: 'Reports',
    icon: 'shield-outline',
    activeOn: ['/admin/reports'],
  },
  {
    href: '/admin/facilities',
    label: 'Facilities',
    icon: 'business-outline',
    activeOn: ['/admin/facilities', '/admin/add-facility', '/admin/pick-location'],
  },
  {
    href: '/admin/runs',
    label: 'Runs',
    icon: 'calendar-outline',
    activeOn: ['/admin/runs', '/admin/add-run'],
  },
  {
    href: '/admin/templates',
    label: 'Templates',
    icon: 'repeat-outline',
    activeOn: ['/admin/templates', '/admin/add-template'],
  },
] as const;

export function AdminNavBar() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {ADMIN_TABS.map((item) => {
        const active = item.activeOn.some((path) => pathname?.startsWith(path));
        return (
          <TouchableOpacity
            key={item.href}
            style={[styles.item, active && styles.itemActive]}
            onPress={() => {
              lightHaptic();
              router.replace(item.href as any);
            }}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${item.label} admin tab`}
          >
            <Ionicons
              name={item.icon}
              size={20}
              color={active ? AdminColors.accentStrong : AdminColors.textMuted}
            />
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 8,
    paddingHorizontal: 6,
    backgroundColor: AdminColors.nav,
    borderTopWidth: 1,
    borderTopColor: AdminColors.border,
  },
  item: {
    flex: 1,
    minHeight: 50,
    borderRadius: AdminRadii.control,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  itemActive: {
    backgroundColor: AdminColors.accentSoft,
    borderColor: AdminColors.border,
  },
  label: {
    color: AdminColors.textMuted,
    fontSize: FontSize.nano,
    fontWeight: FontWeight.bold,
  },
  labelActive: {
    color: AdminColors.accentStrong,
    fontWeight: FontWeight.extraBold,
  },
});
