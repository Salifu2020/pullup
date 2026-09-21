# PullUp — add & improve

Living backlog after the discovery / moderation / SDK 57 / simplicity work (as of Sep 2026).  
Ordered by product leverage for the wedge: **fill calendars → help people pull up**.

---

## Highest leverage

### Supply & discovery
- **Player-facing templates** — one-tap “host this week’s recurring game” for organizers (admin generate RPC already exists; players still can’t easily seed from a template).
- **Seed a few Miami courts** — recurring weekly slots at 2–3 facilities so Discover isn’t empty on cold open.
- **Smarter empty Discover** — when nearby supply is thin, surface Host + Notify before filters/search chrome.
### Hosting
- **Rematch confirm path** — rematch already prefills; consider a one-screen confirm when everything matches defaults.
- **Post after game** — tighten run-recap → next week so hosts close the loop without hunting Create.

### Trust & safety
- **Moderation polish** — report queue already removes content / suspends; add toast/audit note when action succeeds, and surface suspended status on admin player open.
- **Guidelines ↔ product** — ensure Zero Tolerance / suspension copy matches what suspend actually does (signed out, can’t join/post).

---

## Worth doing soon

### Product UX
- **Create Run** — trim format grid to common options up front (`5v5` / `7v7` / `Pickup` + More).

### Native / payments
- **EAS development-device build** — Stripe needs a real native binary; Expo Go still skips PaymentSheet by design.
- **Stripe merchant config** — fill `merchantIdentifier` / Apple Pay when shipping paid runs seriously.

### Ops hygiene
- **Waitlist push** — confirm `WAITLIST_PUSH_SECRET` matches `push_webhook_config.waitlist_push_secret` (migrations 055/056 already applied).
- **Redeploy edge functions** after secret changes: `send-waitlist-push` (now also run_starting + friend_hosted_run), payment functions if touched.
- **Apply migration 057** — friend hosted nearby + run-starting enqueue; enable `pg_cron` if the schedule didn’t attach.
- **Typecheck cleanup** — `tsc` still noisy (Jest types, Deno edge funcs, older screens); not blocking ship, but slows confidence.

---

## Later / deeper

### Growth
- Referral surfaces that feel PullUp (invite to a *specific* upcoming run, not a generic link).
- Share cards / OG previews for facility + run (share-preview function exists — tighten copy and visuals).
- Onboarding: one clear “find a court near you” path vs multi-step preference tour.

### Platform
- Admin delete/ban for comments/DMs beyond soft-remove (hard delete + audit).
- Rate limits / abuse signals on report spam and create-run spam.

### Security follow-ups (if still open)
- Review whether `admins` table SELECT is broader than needed.
- Audit any remaining `WITH CHECK (true)` policies outside the hardened tables.
- Confirm `waitlist-push` rejects unauthenticated calls in production logs.

### Design craft
- *(none open)*

---

## Done recently (don’t re-open without reason)

- Facility polish + empty Host / Notify CTAs  
- Expo SDK 57 + Stripe skipped in Expo Go  
- Same time next week (host) + clash check  
- Collapsible facility Reviews  
- Moderation: remove content + suspend/restore  
- Security: `push_webhook_config`, audit log RPC, waitlist push secret  
- Simplicity pass: Discover, Facility, Run details, Create  
- Comment/message embeds fixed after `removed_by` FK  
- Facility “next up” on cards (time · format · spots) across Discover / browse / map / favorites  
- Icon / splash assets squared + sized (1024 app/adaptive/splash, 48 favicon, 96 notification)  
- Profile simplify: me + next run (stats/achievements dashboard tucked)  
- DM composer calm: text-first; photo / voice / share-run behind “+”  
- Run details People: roster first; carpool / team balancer under More  
- Sparse first viewports: place/type first; demote chip chrome (Facility, Run, Create, Activity)  
- Facility hero map peek (tap for directions; no promo action row)  
- Discover Filters: remember last sport preference locally  
- One-tap share run to all friends via DM (skips friends already going)  
- Push beyond waitlist: run starting + friend hosted nearby (migration 057; redeploy send-waitlist-push)  

---

## How to use this file

1. Pick from **Highest leverage** unless there’s a store/blocker.  
2. Prefer one vertical slice (shippable) over parallel half-done chrome.  
3. When something ships, move it under **Done recently** in the same PR.
