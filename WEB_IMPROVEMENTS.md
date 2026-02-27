# Web Landing Page — Improvements for Later Implementation

Suggestions for improving the PullUp web landing page (`web/index.html` and `web/styles.css`). Use this as a backlog for prioritization and implementation.

---

## Content & Messaging

### 1. Fix "Coming soon" vs. store links
- **Issue:** Both buttons link to App Store and Google Play, but copy says "Coming soon to the App Store & Google Play"
- **Fix:** Either update copy to "Download now" once live, or remove store links until launch

### 2. Platform-specific store badges ✅ Implemented
- **Current:** Official Apple App Store (white SVG) and Google Play badges
- **Enhancement:** Detect user's device and prioritize the relevant store button (or show one CTA)

### 3. Social proof
- User count (e.g., "Join 10,000+ players")
- Testimonial quote
- "As seen in" or press logos if available

### 4. More content sections ✅ Implemented
- **How it works** — 3-step flow (Find → Join → Play)
- **FAQ** — "Is it free?", "Which cities?", "How do paid runs work?", "Can I create my own runs?"
- Optional video or GIF walkthrough of the app

---

## Design

### 5. Hero visual ✅ Implemented
- Phone mockup showing the app in use
- Hero image or illustration
- Subtle parallax or depth effect

### 6. Replace emoji icons with SVG ✅ Implemented
- Feature cards now use inline SVG icons (map pin, lightning bolt, people) in accent green
- Store buttons use official badges (see #2)

### 7. Expand footer ✅ Implemented
- Links: Privacy Policy, Terms of Service, Contact (mailto:support@pullup.app)
- Social links: Instagram, X (Twitter), LinkedIn (update URLs when accounts exist)
- Added privacy-policy.html and terms-of-service.html with legal content
- Optional: newsletter signup

### 8. Add navigation ✅ Implemented
- Sticky header with logo + Features link + Download CTA
- Glass-style backdrop when scrolling
- Smooth scroll to #features and #download anchors

---

## SEO & Meta

### 9. Open Graph & Twitter cards ✅ Implemented
- og:type, og:title, og:description, og:url, og:image, og:image:width/height, og:site_name
- twitter:card (summary_large_image), twitter:title, twitter:description, twitter:image
- **Add `web/og-image.png`** (1200×630) when deploying — image referenced at https://pullup.app/og-image.png

### 10. Canonical URL ✅ Implemented
```html
<link rel="canonical" href="https://pullup.app/" />
```

### 11. Structured data (JSON-LD) ✅ Implemented
- `SoftwareApplication` schema: name, description, iOS/Android, free offer, store URLs via sameAs
- `WebSite` schema for landing page
- Add FAQ schema when FAQ section exists
- Add HowTo schema when "How it works" section is added

### 12. Favicon
- Ensure `favicon.png` exists in `web/`
- Add `apple-touch-icon` for iOS home screen

---

## Performance

### 13. Font loading ✅ Implemented
- Add `&display=swap` to Google Fonts URL (or ensure swap is used)
- Consider loading only critical weights to reduce FOUT
- Reduced to 400;600;700;800, added preload

### 14. Critical CSS ✅ Implemented
- Inline above-the-fold CSS for faster first paint
- Or use `media="print" onload="this.media='all'"` for non-critical styles
- Inline critical block + deferred stylesheet load

### 15. Images ✅ Implemented
- Add proper OG image (1200×630) — add og-image.png before deploy (see web/README.md)
- Use WebP with fallback where applicable
- Lazy-load below-fold images if added
- decoding="async" on store badge images

---

## Conversion

### 16. Emphasize primary CTA
- Make one button more prominent (size, contrast) if both stores are shown

### 17. QR code for desktop
- "Scan to download" QR code for visitors on desktop

### 18. Exit intent (optional)
- Light modal when user scrolls up quickly or moves toward tab close: "Before you go — get the app"

### 19. Above-the-fold CTA
- Ensure at least one CTA is visible without scrolling on mobile

---

## Accessibility

### 20. Focus styles ✅ Implemented
- Visible `:focus-visible` outline on buttons and links for keyboard users
- Example: `outline: 2px solid var(--accent); outline-offset: 2px;`

### 21. Skip link
- Add "Skip to main content" link at top of page for screen reader users

### 22. Color contrast ✅ Implemented
- Verify text/background meets WCAG AA
- Ensure "Coming soon" and feature descriptions have sufficient contrast
- Bumped --text-muted to 0.75, removed opacity from .coming-soon

---

## Technical

### 23. 404 page ✅ Implemented
- Add `404.html` for broken links when deployed

### 24. Analytics
- Google Analytics, Plausible, or similar for traffic and conversion tracking
- Track CTA clicks (which store, which position)

### 25. Schema markup ✅ Implemented
- FAQ schema if FAQ section added
- HowTo schema for "How it works" section

---

## Suggested Priority Order

| Priority | Item | Effort |
|----------|------|--------|
| 1 | Fix "Coming soon" vs. store links | Low |
| 2 | Add OG/Twitter meta tags | Low |
| 3 | Add footer links (Privacy, Terms, Contact) | Low |
| 4 | Add phone mockup or app screenshot to hero | Medium |
| 5 | Add "How it works" section | Medium |
| 6 | Replace emoji CTAs with official store badges | Low |
| 7 | Add social proof (when available) | Low |
| 8 | Add FAQ section | Medium |
| 9 | Focus styles for accessibility | Low |
| 10 | QR code for desktop users | Low |

---

*Last updated: February 2026*
