# PullUp App — Improvements & Feature Ideas

Suggestions for improving the PullUp mobile app and new feature ideas. Use as a backlog for prioritization and implementation.

---

## Quick Improvements

| Area | Suggestion |
|------|-------------|
| **Onboarding** | Streamline first-time flow; make sport preferences and location permission feel natural |
| **Empty states** | Better CTAs when no runs/facilities/friends exist ("Create your first run", "Add a facility") |
| **Run creation** | Pre-fill from templates; "Same as last week" one-tap |
| **Search & filters** | Stronger filters (time, skill, distance); search across runs and facilities |
| **Offline UX** | Graceful offline: cached runs, queue actions, sync when back online |
| **Push notifications** | Smarter triggers: "Spot just opened", "Friend joined your run", "Run starts in 1 hour" |

---

## New Feature Ideas

### 1. Run Streaks & Weekly Challenges
- Gamification: "Play 3 runs this week" or "Visit 5 different facilities"
- Streaks with small rewards; tie into existing achievements
- **Effort:** Medium | **Impact:** Retention

### 2. Carpool / Ride Share (Done)
- "Who's driving?" for runs
- Optional meet-up points; coordinate carpool in run chat
- Fewer no-shows, stronger community
- **Effort:** Medium | **Impact:** Engagement

### 3. Recurring Runs & Subscriptions
- "Every Tuesday 6pm" recurring runs
- One-tap re-join or notify when next instance is posted
- Uses run templates + calendar integration
- **Effort:** Medium | **Impact:** Retention (organizers)

### 4. Waitlist Notifications (Done)
- Notify when a spot opens on a full run
- Uses existing `runWaitlist` + push notifications
- **Effort:** Low | **Impact:** High (fills runs)

### 5. Quick Rematch
- After run recap: "Same group, next week?" one-tap
- Create new run pre-filled from last run
- Surfaces regular crews and recurring games    
- **Effort:** Low | **Impact:** High

### 6. Run Prediction ("Likely to fill") (Done)
- "70% chance this run fills" based on history
- Helps organizers decide; helps players choose runs
- **Effort:** Medium | **Impact:** Medium

### 7. Video Highlights / Post-Game Sharing
- Short clips after a run; share to social
- Uses existing `videoUpload` + `socialShare`
- **Effort:** Medium | **Impact:** Viral potential

### 8. Captain/Organizer Tools
- Quick subs, line changes during the game
- "Start game" / "End game" flow
- Enhance team balancer flow
- **Effort:** Medium | **Impact:** Organizer loyalty

### 9. Skill Verification / Vouching
- Players vouch for each other's skill level
- Improves matching and team balancing
- **Effort:** Medium | **Impact:** Trust, quality

### 10. Weather-Aware Suggestions
- "Perfect for outdoor soccer today"
- Uses existing `weather` service
- **Effort:** Low | **Impact:** Nice-to-have

---

## Suggested Priority Order

| Priority | Feature | Effort | Why |
|----------|---------|--------|-----|
| 1 | Waitlist notifications | Low | Fills runs, high impact |
| 2 | Quick rematch | Low | Retention, simple to build |
| 3 | Run streaks & challenges | Medium | Gamification, uses achievements |
| 4 | Recurring runs | Medium | Organizer retention |
| 5 | Carpool option | Medium | Community, fewer no-shows |
| 6 | Run prediction | Medium | Helps decision-making |
| 7 | Video highlights | Medium | Viral, shareability |
| 8 | Captain tools | Medium | Organizer loyalty |
| 9 | Skill vouching | Medium | Trust, matching |
| 10 | Weather suggestions | Low | Polish |

---

## Implementation Notes

- **Waitlist notifications:** Extend `runWaitlist` service; add push when participant leaves
- **Quick rematch:** Add "Create similar run" from run-details or run-recap; pre-fill from last run
- **Recurring runs:** New `recurring_runs` table or flag on runs; cron/edge function to create instances
- **Run prediction:** Analytics on run fill rates by time/sport/facility; surface in UI

---

*Last updated: February 2026*
