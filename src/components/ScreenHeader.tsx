import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Colors, FontSize, FontWeight } from '../styles/typography';

interface HeaderAction {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
  badge?: number;
  loading?: boolean;
}

interface ScreenHeaderProps {
  /** Title displayed in the centre */
  title: string;
  /** Override the default back-arrow behaviour */
  onBack?: () => void;
  /** Hide the back button entirely (e.g. for root-level modals) */
  hideBack?: boolean;
  /** Use a close icon instead of a back arrow */
  closeIcon?: boolean;
  /** Right-side action buttons (max 2–3) */
  actions?: HeaderAction[];
  /** Custom right-side element (takes precedence over `actions`) */
  rightElement?: React.ReactNode;
  /** Show a coloured badge with `title` — use for things like "Beta" */
  titleBadge?: string;
}

/**
 * Shared header for all pushed (non-tab) screens.
 *
 * Renders a standard dark header row:
 *   [ back-pill ]   Title   [ action(s) / spacer ]
 *
 * Usage:
 *   <ScreenHeader title="Friends" />
 *   <ScreenHeader title="Create League" closeIcon onBack={...} />
 *   <ScreenHeader title="Manage Runs" actions={[{ icon: 'add', onPress: ... }]} />
 */
export function ScreenHeader({
  title,
  onBack,
  hideBack = false,
  closeIcon = false,
  actions,
  rightElement,
  titleBadge,
}: ScreenHeaderProps) {
  const router = useRouter();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  // Determine right-side width so the title stays centred
  const actionCount = actions?.length ?? 0;
  const rightWidth = rightElement ? undefined : Math.max(40, actionCount * 48);

  return (
    <BlurView intensity={80} tint="dark" style={styles.header}>
      {/* Left: back button or spacer */}
      {hideBack ? (
        <View style={styles.pill} />
      ) : (
        <TouchableOpacity
          onPress={handleBack}
          style={styles.pill}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons
            name={closeIcon ? 'close' : 'arrow-back'}
            size={22}
            color="#fff"
          />
        </TouchableOpacity>
      )}

      {/* Centre: title + optional badge */}
      <View style={styles.titleContainer}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {titleBadge && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{titleBadge}</Text>
          </View>
        )}
      </View>

      {/* Right: custom element, action buttons, or spacer */}
      {rightElement ? (
        <View style={styles.rightElement}>{rightElement}</View>
      ) : actions && actions.length > 0 ? (
        <View style={[styles.actionsRow, { width: rightWidth }]}>
          {actions.map((action, idx) => (
            <TouchableOpacity
              key={idx}
              style={styles.pill}
              onPress={action.onPress}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={action.icon}
                size={20}
                color={action.color ?? '#fff'}
              />
              {action.badge !== undefined && action.badge > 0 && (
                <View style={styles.actionBadge}>
                  <Text style={styles.actionBadgeText}>{action.badge}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <View style={{ width: 40 }} />
      )}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 56 : 44,
    paddingBottom: 14,
    backgroundColor: 'rgba(10,26,16,0.65)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },

  // Pill-shaped circle button (back / close / action)
  pill: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Title
  titleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  title: {
    fontSize: FontSize.sectionHeader,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  badge: {
    backgroundColor: Colors.accentSubtle,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: FontSize.nano,
    fontWeight: FontWeight.bold,
    color: Colors.accent,
  },

  // Right side
  rightElement: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },

  // Badge on action button (e.g. unread count)
  actionBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: Colors.error,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  actionBadgeText: {
    fontSize: FontSize.badge,
    fontWeight: FontWeight.bold,
    color: '#fff',
  },
});
