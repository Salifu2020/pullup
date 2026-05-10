import { TextStyle } from 'react-native';

// ══════════════════════════════════════════════════════════════
// PullUp Design System — Typography
// ══════════════════════════════════════════════════════════════
//
// Usage:
//   import { T, Colors, Fonts } from '../src/styles/typography';
//   <Text style={T.screenTitle}>Messages</Text>
//   <Text style={[T.body, { color: Colors.textSecondary }]}>Hello</Text>
//
// You can spread or compose these with local styles:
//   myStyle: { ...T.sectionHeader, marginBottom: 12 }

// ── Font Family Names ────────────────────────────────────────
// Loaded in app/_layout.tsx via useFonts() from assets/fonts/.
// These match the object keys passed to useFonts().
export const Fonts = {
  regular: 'PlusJakartaSans_400Regular',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
  black: 'PlusJakartaSans_800ExtraBold', // 900 not available; 800 ExtraBold is the heaviest weight
} as const;

// ── Color Tokens ────────────────────────────────────────────

export const Colors = {
  /** Primary backgrounds */
  bg: '#0a1a10',
  bgCard: 'rgba(255,255,255,0.06)',
  bgCardElevated: 'rgba(255,255,255,0.08)',
  /** Dark card variant — more opaque, inset feel for emphasis or hierarchy */
  bgCardDark: 'rgba(0,0,0,0.35)',
  bgCardDarkElevated: 'rgba(0,0,0,0.5)',
  /**
   * Premium opaque surface (dashboard mock) — stats, map chrome, elevated rows
   */
  surfaceCard: '#141f16',
  surfaceCardBorder: 'rgba(57, 255, 20, 0.14)',

  /** Accent (primary green) — CTAs, success, joined state */
  accent: '#34C759',
  accentDark: '#1B7A42',
  accentSubtle: 'rgba(52,199,89,0.12)',
  accentBorder: 'rgba(52,199,89,0.25)',

  /**
   * Link / map / informational actions (electric teal, not primary CTA green)
   */
  accentLink: '#2DD4BF',
  accentLinkMuted: 'rgba(45, 212, 191, 0.88)',
  accentLinkSubtle: 'rgba(45, 212, 191, 0.12)',
  accentLinkBorder: 'rgba(45, 212, 191, 0.38)',

  /** Secondary accent — warm amber for highlights, live moments, section accents */
  accentWarm: '#F59E0B',
  accentWarmSubtle: 'rgba(245,158,11,0.15)',
  accentWarmBorder: 'rgba(245,158,11,0.35)',

  /** Text */
  textPrimary: '#fff',
  textLight: '#e8f5e9',       // hero names, big stat values on dark green bg
  textGreenMid: '#cde6d0',   // secondary text on dark green backgrounds
  textGreenMuted: '#b8d4be', // muted text on dark green backgrounds
  textSecondary: 'rgba(255,255,255,0.7)',
  textTertiary: 'rgba(255,255,255,0.65)',
  textMuted: 'rgba(255,255,255,0.55)',
  textFaint: 'rgba(255,255,255,0.3)',
  textDisabled: 'rgba(255,255,255,0.2)',
  /** For icons/labels on dark bg — maps to #666/#667 usage */
  textIconMuted: 'rgba(255,255,255,0.45)',
  /** Light-theme muted text (e.g. EmptyState subtitle) */
  textMutedLight: '#888888',

  /** Semantic */
  error: '#FF3B30',
  /** Warnings & conflict-style states — aligned with “run details” mock */
  warning: '#F59E0B',
  info: '#5AC8FA',
  gold: '#FFD700',

  /** Borders */
  border: 'rgba(255,255,255,0.08)',
  borderLight: 'rgba(255,255,255,0.12)',
} as const;

// ── Spacing (for consistent padding, gaps, radii) ──────────────────────────

export const Spacing = {
  screen: 16,
  card: 14,
  cardRadius: 14,
  sectionGap: 24,
  itemGap: 12,
} as const;

// ── Type Scale ──────────────────────────────────────────────
//
// Role                 Size   Weight   Use
// ────────────────     ────   ──────   ───────────────────────
// screenTitle          28     900      Tab screen titles (Messages, Profile)
// pageTitle            22     800      Greeting, hero names, big numbers
// sectionHeader        17     800      Section titles with icons
// cardTitle            15     700      Card headings, list item names
// body                 14     600      Default body text, descriptions
// bodySmall            13     600      Chip text, meta info, secondary body
// caption              12     600      Timestamps, distances, metadata
// micro                11     700      Badges, count labels, small tags
// nano                 10     700      Uppercase stat labels, tiny tags
// badge                9      700      Notification counts, tiny badges

export const FontSize = {
  screenTitle: 28,
  pageTitle: 22,
  modalTitle: 20,
  sectionHeader: 17,
  bodyLarge: 16,
  cardTitle: 15,
  body: 14,
  bodySmall: 13,
  caption: 12,
  micro: 11,
  nano: 10,
  badge: 9,
} as const;

export const FontWeight = {
  black: '900' as const,
  extraBold: '800' as const,
  bold: '700' as const,
  semiBold: '600' as const,
  medium: '500' as const,
  regular: '400' as const,
};

// ── Composed Text Styles ────────────────────────────────────

export const T: Record<string, TextStyle> = {
  // ── Screen-level ──────────────────────────────────────────

  /** Big tab screen titles: "Messages", "Activity", "Profile" */
  screenTitle: {
    fontFamily: Fonts.black,
    fontSize: FontSize.screenTitle,
    fontWeight: FontWeight.black,
    color: Colors.textLight,
  },

  /** Sub-screen page titles: nav-bar titles for pushed screens */
  pageTitle: {
    fontFamily: Fonts.bold,
    fontSize: 18,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  /** Hero text: greeting, profile name, big numbers */
  heroTitle: {
    fontFamily: Fonts.extraBold,
    fontSize: FontSize.pageTitle,
    fontWeight: FontWeight.extraBold,
    color: Colors.textPrimary,
  },

  /** Screen subtitle: appears below screen title (teal link tone, not primary CTA) */
  screenSubtitle: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.accentLink,
  },

  // ── Section-level ─────────────────────────────────────────

  /** Section header: "Facilities", "Quick Join", "Friends Playing" */
  sectionHeader: {
    fontFamily: Fonts.extraBold,
    fontSize: FontSize.sectionHeader,
    fontWeight: FontWeight.extraBold,
    color: Colors.textPrimary,
  },

  /** Section header for settings / muted contexts */
  sectionHeaderMuted: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // ── Card-level ────────────────────────────────────────────

  /** Card title: facility name, player name, conversation name */
  cardTitle: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  /** Card title — larger variant for primary list items */
  cardTitleLarge: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  // ── Body text ─────────────────────────────────────────────

  /** Default body text */
  body: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
  },

  /** Smaller body text: chip text, secondary descriptions */
  bodySmall: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
  },

  /** Body text but in primary color (for emphasis) */
  bodyStrong: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  // ── Captions & meta ───────────────────────────────────────

  /** Timestamps, distances, meta info */
  caption: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },

  /** Caption with stronger visual weight */
  captionStrong: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },

  // ── Micro labels ──────────────────────────────────────────

  /** Small labels: badge text, count text, tag text */
  micro: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.micro,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  /** Uppercase stat labels: "RUNS", "FRIENDS", "CHECK-INS" */
  statLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSize.nano,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },

  /** Big stat value: "42", "4.5", "12" */
  statValue: {
    fontFamily: Fonts.extraBold,
    fontSize: FontSize.pageTitle,
    fontWeight: FontWeight.extraBold,
    color: Colors.textPrimary,
  },

  /** Accent stat value */
  statValueAccent: {
    fontFamily: Fonts.extraBold,
    fontSize: FontSize.pageTitle,
    fontWeight: FontWeight.extraBold,
    color: Colors.accent,
  },

  /** Notification count badge */
  badgeText: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.badge,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  // ── Buttons ───────────────────────────────────────────────

  /** Primary button label */
  button: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  /** Small button / chip label */
  buttonSmall: {
    fontFamily: Fonts.bold,
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  /** Tappable / inline link text */
  link: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.accentLink,
  },

  /** Hero display — onboarding / profile headers (gamified surfaces only) */
  heroDisplay: {
    fontFamily: Fonts.black,
    fontSize: 26,
    fontWeight: FontWeight.black,
    color: Colors.textPrimary,
    letterSpacing: -0.75,
  },

  // ── Empty states ──────────────────────────────────────────

  /** Empty state title */
  emptyTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSize.sectionHeader,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
  },

  /** Empty state subtitle */
  emptySubtitle: {
    fontFamily: Fonts.regular,
    fontSize: FontSize.body,
    fontWeight: FontWeight.medium,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
};
