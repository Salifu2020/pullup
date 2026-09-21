# PullUp — add & improve

Living backlog after the **soccer games-first, admin-scheduled** wedge (Sep 2026).  
Product stance:
- **Soccer pickup for now** — Discover is a match feed; courts live on Map.
- **Admin controls the calendar** — players join; they don’t create matches.

Ordered by leverage: **fill the match calendar → help people pull up**.

---

## Highest leverage

### Supply (empty Discover is the blocker)
Without admin-posted soccer matches, Discover looks dead on cold open.
- **Seed a few Miami soccer courts** — recurring weekly slots at 2–3 facilities (admin / templates / SQL).
- **Admin templates UX** — one-tap generate from existing run templates (RPC exists; make the admin path effortless).
- **Ops cadence** — weekly admin habit: post next week’s slots before the feed goes empty.

### Player loop (join-only)
- **Empty match feed** — Host is gone for players; keep Notify / Browse courts as the calm fallback.
- **Map ↔ matches** — Map is still facility-first; surface “games here” so courts → matches feels premium.
- **Create Run (admin)** — trim format grid to `5v5` / `7v7` / `Pickup` + More on admin create paths (`/create-run`, `/admin/add-run`).

### Trust & safety
- **Moderation polish** — success toast + suspended status on admin player open.
- **Guidelines ↔ product** — Zero Tolerance / suspension copy must match behavior.

---

## Worth doing soon

### Discover / soccer polish
- **Marketing copy** — align `web/` landing/OG with soccer-first + curated schedule (not “anyone can host”).
- Rematch / “same time next week” stays **admin-only** (already gated).

### Native / payments
- **EAS development-device build** — Stripe needs a real native binary; Expo Go skips PaymentSheet.
- **Stripe merchant config** — Apple Pay when shipping paid runs seriously.

### Ops hygiene
- **Apply migration 057** — friend hosted + run-starting enqueue; confirm `pg_cron`.
- **Apply migration 058** — re-assert admin-only run INSERT (RLS was already admin-create since 002).
- **Redeploy** `send-waitlist-push`.
- Confirm `WAITLIST_PUSH_SECRET` ↔ config.
- **Typecheck cleanup** — not blocking ship.

---

## Later / deeper

### Growth
- Referral to a *specific* upcoming match.
- Share cards / OG for match + court (soccer visuals).
- Onboarding: shorter “find a match near you” (sports step already soccer-only).

### Platform
- Admin hard-delete for comments/DMs + audit.
- Rate limits on report spam / join spam.
- Don’t re-open player-hosted create without an explicit product decision.

### Security follow-ups (if still open)
- `admins` SELECT scope; leftover `WITH CHECK (true)`; waitlist-push auth in prod logs.

### Design craft
- Premium match-row polish without badge piles.
- Keep non-soccer deep links joinable; no sport filters on Discover.

---

## Done recently (don’t re-open without reason)

### Product stance
- Discover **games-first**: soccer match feed; courts via Map; When / Sort filters
- Soccer-centric hosted sports + onboarding
- **Admin-only match creation** — player Host CTAs removed; `/create-run` gated; rematch/recap admin-only; migration 058
- Create Run prefers soccer courts (admin picker)
- Share-preview blurb soccer-first

### Earlier shipping
- Facility polish + Notify CTAs  
- Expo SDK 57 + Stripe skipped in Expo Go  
- Same time next week (host/admin) + clash check  
- Collapsible facility Reviews  
- Moderation + security hardening  
- Facility “next up” on map / browse / favorites  
- Profile / DM / People simplify  
- Facility hero map peek  
- One-tap share run to all friends  
- Push: waitlist + run starting + friend hosted nearby  

*Superseded:* player-facing Host / create-run freedom; Discover sport-filter prefs (replaced by When/Sort).

---

## How to use this file

1. Prefer **Supply** until Discover shows real soccer matches on cold open.  
2. Ship one vertical slice; move finished work under **Done**.  
3. Don’t re-open player-hosted matches or multi-sport Discover without an explicit product decision.
