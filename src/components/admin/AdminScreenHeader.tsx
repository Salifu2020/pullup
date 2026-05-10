import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AdminColors, AdminRadii } from '../../styles/adminTheme';
import { FontSize, FontWeight } from '../../styles/typography';

interface AdminHeaderAction {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
  badge?: number;
  label?: string;
}

interface AdminScreenHeaderProps {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  hideBack?: boolean;
  closeIcon?: boolean;
  actions?: AdminHeaderAction[];
  rightElement?: React.ReactNode;
}

export function AdminScreenHeader({
  title,
  eyebrow = 'Staff workspace',
  subtitle,
  hideBack = false,
  closeIcon = false,
  actions,
  rightElement,
}: AdminScreenHeaderProps) {
  const router = useRouter();

  return (
    <View style={styles.header}>
      <View style={styles.row}>
        {hideBack ? (
          <View style={styles.backSpacer} />
        ) : (
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.iconButton}
            activeOpacity={0.75}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={closeIcon ? 'Close admin screen' : 'Go back'}
          >
            <Ionicons name={closeIcon ? 'close' : 'arrow-back'} size={21} color={AdminColors.text} />
          </TouchableOpacity>
        )}

        <View style={styles.titleBlock}>
          <View style={styles.eyebrowRow}>
            <Ionicons name="shield-checkmark" size={12} color={AdminColors.accentStrong} />
            <Text style={styles.eyebrow} numberOfLines={1}>{eyebrow}</Text>
          </View>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
        </View>

        {rightElement ? (
          <View style={styles.rightElement}>{rightElement}</View>
        ) : actions && actions.length > 0 ? (
          <View style={styles.actions}>
            {actions.map((action, index) => (
              <TouchableOpacity
                key={`${action.icon}-${index}`}
                onPress={action.onPress}
                style={styles.actionButton}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={action.label}
              >
                <Ionicons name={action.icon} size={18} color={action.color || AdminColors.accentStrong} />
                {action.label ? <Text style={styles.actionLabel}>{action.label}</Text> : null}
                {action.badge !== undefined && action.badge > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{action.badge}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={styles.backSpacer} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: AdminColors.header,
    borderBottomWidth: 1,
    borderBottomColor: AdminColors.border,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backSpacer: {
    width: 40,
    height: 40,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: AdminRadii.control,
    backgroundColor: AdminColors.surfaceRaised,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  eyebrow: {
    color: AdminColors.accentStrong,
    fontSize: FontSize.nano,
    fontWeight: FontWeight.extraBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    color: AdminColors.text,
    fontSize: FontSize.sectionHeader,
    fontWeight: FontWeight.extraBold,
  },
  subtitle: {
    color: AdminColors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionButton: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: AdminRadii.control,
    backgroundColor: AdminColors.accentSoft,
    borderWidth: 1,
    borderColor: AdminColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    flexDirection: 'row',
    gap: 6,
  },
  actionLabel: {
    color: AdminColors.accentStrong,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extraBold,
  },
  rightElement: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AdminColors.danger,
  },
  badgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: FontWeight.extraBold,
  },
});
