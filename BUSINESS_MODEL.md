# PullUp — Business Model

This document outlines PullUp’s business model, revenue streams, unit economics, and how the product is structured to generate sustainable revenue.

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Value Proposition](#value-proposition)
3. [Revenue Streams](#revenue-streams)
4. [Current vs. Planned Revenue](#current-vs-planned-revenue)
5. [Unit Economics](#unit-economics)
6. [Target Customers](#target-customers)
7. [Competitive Moat](#competitive-moat)
8. [Revenue Roadmap](#revenue-roadmap)

---

## Executive Summary

**PullUp** is a mobile app that connects recreational athletes to find and join local pickup sports games (basketball, soccer, volleyball, etc.). The core product is **free for all users**. Revenue comes from:

- **Primary today:** Player entry fees on paid runs ($3–$20 per run)
- **Primary future:** B2B revenue from facilities (sponsored listings, SaaS)
- **Secondary:** Ads, partnerships, data insights, premium organizer tools

**Model:** Players stay free; facilities and brands pay. Network effects drive user growth while B2B revenue funds operations.

---

## Value Proposition

### For Players (B2C)

| Benefit | Description |
|---------|-------------|
| **Discover games** | Find pickup runs near you by sport, time, and location |
| **Join easily** | One-tap join (free runs) or pay-to-join (paid runs) |
| **Create runs** | Organize your own games, set format, max players, entry fee |
| **Community** | Leagues, friends, referrals, run chat |
| **No friction** | No group chat chaos; structured, reliable scheduling |

### For Facilities (B2B)

| Benefit | Description |
|---------|-------------|
| **Fill off-peak hours** | Attract players who discover facility via app |
| **Visibility** | Sponsored listings, featured placement, search priority |
| **Insights** | Analytics on player demographics, peak times, utilization |
| **Management** | SaaS tools for reservations, scheduling, reviews |

---

## Revenue Streams

### 1. Paid Run Entry Fees (Live)

**Status:** ✅ Implemented

**Flow:**
- Organizers set an entry fee ($3–$20, default $5) when creating a run
- Organizers join their own runs for free
- Other players pay via Stripe Payment Sheet before joining
- Payment is processed by Stripe; funds go to PullUp’s Stripe account

**Implementation:** `create-payment-intent` and `confirm-payment-and-join` Edge Functions; `run_payments` table; `PayToJoinModal` in-app.

**Future:** Introduce transaction fees (e.g., 5% + $0.30) and/or payout to organizers/facilities via Stripe Connect.

---

### 2. Sponsored Facility Listings (Planned)

**Status:** 📋 Planned (Phase 1)

**Model:** Facilities pay for enhanced visibility and features.

| Tier | Price | Features |
|------|-------|----------|
| Basic | $0 | Listed in app, basic info |
| Verified | $49/mo | Verified badge, priority search, respond to reviews |
| Featured | $149/mo | Homepage placement, push to nearby users, analytics |
| Premium | $299/mo | All above + run creation, booking integration, dedicated support |

**Value:** Increased court utilization, new player acquisition, demographic insights.

---

### 3. In-App Advertising (Planned)

**Status:** 📋 Planned (Phase 1)

**Model:** Non-intrusive, contextually relevant ads (sports/fitness).

| Placement | Format | CPM Estimate |
|-----------|--------|--------------|
| Home Feed | Native card | $8–15 |
| Post-Game | Interstitial | $15–25 |
| Facility Page | Banner | $5–10 |

**Guidelines:** No ads during game organization flow; max 3 per session; users can hide irrelevant ads.

---

### 4. Facility Management SaaS (Planned)

**Status:** 📋 Planned (Phase 2)

**Product:** "PullUp for Facilities"

| Plan | Price | Best For |
|------|-------|----------|
| Starter | $99/mo | Single location |
| Pro | $249/mo | Multi-court, gyms |
| Enterprise | Custom | Rec departments, chains |

**Features:** Dashboard, court reservation integration, auto-scheduling, demographics, revenue tracking, announcements, review management.

---

### 5. Premium Organizer Tools (Planned)

**Status:** 📋 Planned (Phase 3)

**Product:** PullUp Organizer Pro — $4.99/month

- Advanced scheduling, recurring games, templates
- Priority support, extended analytics
- Custom branding, 50+ player games
- Ad-free experience

**Conversion:** First month free for organizers with 5+ games. Core features never gated.

---

### 6. Transaction Fees (Planned)

**Status:** 📋 Planned (Phase 3+)

| Fee Type | Rate |
|----------|------|
| Court fee collection | 5% + $0.30 |
| Tournament entry | 5–10% |
| Organizer tips | 10% |
| Premium game spots | 20% of fee |

---

### 7. Equipment & Apparel Partnerships (Planned)

**Status:** 📋 Planned (Phase 2+)

- Affiliate links (5–15% commission)
- Sponsored equipment placement
- Co-branded merchandise
- Equipment rental (10–15% transaction fee)

---

### 8. Data & Insights (Planned)

**Status:** 📋 Planned (Phase 3+)

| Product | Customer | Price |
|---------|----------|-------|
| City Sports Report | Planners, real estate | $2,500/report |
| Brand Insights | Sports brands | $10K+/quarter |
| Facility Benchmarks | Facility owners | $500/report |

**Privacy:** Aggregated, anonymized data only. Opt-out available.

---

## Current vs. Planned Revenue

| Stream | Status | Notes |
|--------|--------|-------|
| Paid run entry fees | Live | Full amount to PullUp; no fee split yet |
| Sponsored listings | Planned | Primary B2B driver |
| In-app ads | Planned | Secondary |
| Facility SaaS | Planned | High LTV |
| Organizer Pro | Planned | Optional upsell |
| Transaction fees | Planned | When Connect / splits added |
| Equipment partnerships | Planned | Affiliates, sponsors |
| Data insights | Planned | B2B reports |

---

## Unit Economics

### Year 1 Targets

| Metric | Target |
|--------|--------|
| **CAC (player)** | < $15 |
| **LTV (player)** | $0 (app free) — growth focus |
| **Facility CAC** | < $200 |
| **Facility LTV** | $2,000+ |
| **MRR (end of Year 1)** | $25K |

### North Star Metric

**Weekly Active Games (WAG):** Games with 4+ participants per week.

### Supporting Metrics

| Category | Metric | Year 1 Target |
|---------|--------|---------------|
| Acquisition | Monthly new users | 10K/month |
| Activation | Join first game within 7 days | 40% |
| Retention | 30-day retention | 35% |
| Engagement | Games per active user/month | 3+ |
| Virality | K-factor (invites that convert) | 0.5+ |

---

## Target Customers

### Primary (B2C)

| Segment | Description | Pain Point |
|---------|-------------|------------|
| Casual Athletes (18–35) | Play 1–3x/week recreationally | Hard to find consistent games |
| New Residents | Recently moved cities | Don’t know where or who to play with |
| Former Athletes | Want to stay active | Miss organized, flexible play |
| Fitness Enthusiasts | Want social alternatives to gym | Boredom, lack of community |

### Secondary (B2B)

| Segment | Need | Revenue Opportunity |
|---------|------|---------------------|
| Facility owners | Higher court utilization | Sponsored listings, SaaS |
| League organizers | Manage rec leagues | Premium organizer tools |
| Sports brands | Reach active consumers | Partnerships, affiliates |
| Local businesses | Customers near facilities | Location-based ads |

---

## Competitive Moat

1. **Sports-first UX** — Purpose-built for pickup; not a generic events app
2. **Local depth** — Dominate 5 cities before broad expansion
3. **Community trust** — Local champions and facility partnerships
4. **Simplicity** — Faster time-to-first-game than alternatives
5. **Two-sided value** — Free for players; facilities pay for reach

---

## Revenue Roadmap

| Phase | Timeline | Focus | MRR Target |
|-------|----------|-------|------------|
| **1. Foundation** | Months 1–3 | Ads, 10 sponsored facilities, ASO | — |
| **2. Scale** | Months 4–6 | Facility SaaS beta, 50 facilities, 1 brand partner | — |
| **3. Monetize** | Months 7–12 | Full SaaS, transaction fees, Organizer Pro | $25K |
| **4. Expand** | Year 2 | National partnerships, universities, international | $100K |

---

## Key Takeaways

1. **Users stay free** — Network effects depend on maximum adoption
2. **B2B drives revenue** — Facilities and brands pay; players don’t
3. **Paid runs are live** — Entry fees already flow through Stripe
4. **Value exchange** — Every monetization must benefit users or facilities
5. **City-by-city growth** — Depth in fewer markets beats shallow national presence

---

*Document Version: 1.0*  
*Last Updated: February 2026*
