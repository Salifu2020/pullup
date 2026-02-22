# PullUp — UI Improvements & New Features

A consolidated list of improvements and features to consider for the PullUp app. Items are grouped into **UI Improvements** (polish, consistency, accessibility) and **New Features** (new functionality).

---

## Part 1: UI Improvements

### 1.1 Spacing & Design Tokens

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Shared spacing constants** | Add `Spacing.screen`, `Spacing.card`, `Spacing.sectionGap`, `Spacing.itemGap` to typography.ts; replace ad-hoc padding/margins across screens | Low | Low |
| **Finish Colors migration** | Replace remaining hardcoded grays (#666, #667, #999) in run-details, PositionSelector, SmartSuggestions, AddPlaylistModal, ReferralCard, RunCard, RainCheckBadge, ShareSheet, admin screens | Low | Medium |

---

### 1.2 Loading & Skeleton Consistency

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Pull-to-refresh on Profile** | Add `RefreshControl` so users can refresh profile data | Low | Medium |
| **Skeleton for Quick Join / Smart Suggestions** | Light skeleton placeholders on Discover while these blocks load | Low | Medium |
| **Map loading overlay** | Semi-transparent overlay with spinner while facilities load on map-browse | Low | Medium |
| **Consistent skeleton timing** | Ensure skeleton-to-content transitions feel smooth across Feed, Messages, Discover | Low | Low |

---

### 1.3 Tab Bar & Navigation

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Messages tab unread badge** | Show total unread DM count on Messages tab icon (similar to notification bell) | Low | High |
| **PullUp FAB on Discover** | Floating "Create Run" button for faster access to run creation | Low | High |
| **Tab label contrast** | Slightly larger labels or improved contrast for accessibility | Low | Low |

---

### 1.4 Accessibility & Safe Area

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Safe area insets** | Replace fixed `paddingTop` (54–60) with `useSafeAreaInsets()` for notch/Dynamic Island compatibility on tab screens | Low | Medium |
| **Accessibility roles & labels** | Ensure all interactive elements have `accessibilityRole` and `accessibilityLabel` | Medium | Medium |
| **Contrast audit** | Check `Colors.textMuted` and similar tokens for WCAG AA compliance on dark background | Low | Medium |
| **Accessibility hints** | Add `accessibilityHint` for non-obvious actions (e.g., "Double-tap to join run") | Low | Low |

---

### 1.5 General UX Polish

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Swipe-to-refresh everywhere** | Add refresh to Profile, facility detail, player profile | Low | Medium |
| **Bottom sheet for run preview** | Quick join from facility/feed cards without full navigation to run-details | Medium | High |
| **Dark mode intensity option** | Optional "soft dark" theme for users who find current bg too dark | Medium | Low |
| **Offline indicator** | Banner or subtle indicator when network is unavailable | Low | Medium |
| **Toast/snackbar system** | For success/error feedback (e.g., "Run created", "Copied to clipboard") | Medium | Medium |
| **First-time empty state (Discover)** | E.g., "Enable location to find games near you" with illustration for new users | Low | Medium |
| **Onboarding clarity** | Ensure onboarding explains core value (find games, create runs, add friends) before dropping users in | Low | Medium |

---

### 1.6 Bookings & Run History Organization

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Date grouping for Bookings** | Group runs by Today / Tomorrow / This Week / Later (like facility screen) instead of flat list | Medium | Medium |
| **Date grouping for Run History** | Same date bucketing for past runs | Medium | Medium |

---

## Part 2: New Features

### 2.1 Messaging & Social

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Batch user lookups in getConversations** | Single query for all `otherId`s instead of per-conversation loop | Low | Medium |
| **Realtime for conversation list** | Subscribe to new DMs so list and unread counts update live | Low | High |
| **Offline / caching (Messages)** | Cache recent conversations; queue sends when offline, sync when back online | Medium | High |
| **Push notifications for DMs** | Push when new DM arrives (e.g. via Supabase Edge Function) | Medium | High |
| **Notification preferences for DMs** | Mute specific conversations; customize DM notification behavior | Low | Medium |
| **Block / report** | Block user (hide conversation, prevent messages); report user or message | Medium | High |
| **Content moderation** | Filter or flag inappropriate content before sending | Medium | Medium |
| **Message search** | Full-text search across conversations | Medium | Medium |
| **Archive conversations** | Archive instead of delete; hide but recover later | Low | Medium |

---

### 2.2 Viral & Sharing

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **One-tap share to Instagram Stories** | Share run with branded sticker/link | Low | High |
| **Post-game highlights** | Shareable stats, streaks, recap after check-in | Medium | Medium |
| **"Challenge Friends"** | "I'm playing at [Facility]" — invite to join | Low | Medium |
| **City/facility leaderboards** | Shareable rankings by city or facility | Medium | Medium |

---

### 2.3 Discovery & Runs

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Run notifications radius** | "Notify me when a run is created within X mi of me" | Medium | High |
| **Saved/favorite runs** | Save runs to a watchlist before joining | Low | Medium |
| **Run recommendations** | ML or heuristic suggestions based on history, friends, distance | High | High |
| **Recurring run discovery** | Surface template-based recurring runs in discover | Medium | Medium |

---

### 2.4 Monetization & B2B

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Sponsored facility listings** | Verified/Featured tiers for facilities | High | High |
| **In-app advertising** | Native ads in feed, post-game screen, facility page | Medium | Medium |
| **Facility management SaaS** | "PullUp for Facilities" dashboard for owners | High | High |
| **Premium Organizer Pro** | $4.99/mo: advanced scheduling, analytics, ad-free | Medium | Medium |
| **Equipment / apparel partnerships** | Affiliate links, sponsored gear | Medium | Low |

---

### 2.5 Leagues & Competition

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **League run discovery** | Surface league runs in main discover flow | Medium | Medium |
| **Tournament creation** | Create bracket-style tournaments with entry fees | High | High |
| **Skill-based matchmaking** | Match players by skill level for balanced games | High | Medium |

---

### 2.6 Profile & Stats

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Public stats page** | Shareable profile with games played, check-ins, streak | Low | Medium |
| **Achievement sharing** | Share achievements to social after unlock | Low | Medium |
| **Facility badges** | "Regular at [Facility]" or "First game at [Facility]" | Medium | Low |

---

### 2.7 Facility & Location

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Facility waitlist / booking** | Reserve courts through app; integration with facility systems | High | High |
| **Indoor vs outdoor filter** | Filter facilities/runs by indoor/outdoor | Low | Medium |
| **Parking / amenities tags** | More granular facility filters | Low | Low |
| **User-submitted facility photos** | Crowdsource facility images | Medium | Medium |

---

### 2.8 Miscellaneous

| Item | Description | Effort | Impact |
|------|-------------|--------|--------|
| **Voice shortcuts expansion** | More custom phrases for common actions | Low | Low |
| **Widgets (iOS/Android)** | Home screen widget showing next run or nearby runs | Medium | Medium |
| **Apple Watch / Wear OS** | Quick view of today's runs, check-in | High | Medium |
| **Multi-sport filter on discover** | Filter by basketball, soccer, volleyball etc. (already partial) | Low | Low |

---

## Summary: Quick Wins

| Category | Item | Effort | Impact |
|----------|------|--------|--------|
| UI | Messages tab unread badge | Low | High |
| UI | PullUp FAB on Discover | Low | High |
| UI | Swipe-to-refresh on Profile | Low | Medium |
| UI | Safe area insets | Low | Medium |
| UI | Finish Colors migration | Low | Medium |
| Feature | Realtime conversation list | Low | High |
| Feature | One-tap share to Instagram | Low | High |
| Feature | "Challenge Friends" invite | Low | Medium |
| Feature | Date grouping for Bookings | Medium | Medium |

---

## Sources

- **UI Audit** (`UI_AUDIT.md`) — completed items struck through in source
- **Messages** (`MESSAGES_IMPROVEMENTS.md`) — remaining messaging items
- **Marketing** (`MARKETING_AND_MONETIZATION.md`) — viral loops, monetization, roadmap
- **Codebase exploration** — run organization, facility flow, discover flow
