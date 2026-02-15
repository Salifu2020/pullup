/**
 * Offline cache for facilities and upcoming runs.
 *
 * Uses AsyncStorage to persist data locally. When the network is unavailable
 * the app can read from cache so users see their last-fetched content
 * instead of empty screens.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Facility, Run } from '../types';

// ─── Cache Keys ─────────────────────────────────────────────────
const FACILITIES_KEY = 'offline_cache_facilities';
const RUNS_KEY = 'offline_cache_runs';
const CACHE_TS_FACILITIES = 'offline_cache_ts_facilities';
const CACHE_TS_RUNS = 'offline_cache_ts_runs';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

// ─── Facilities ─────────────────────────────────────────────────

/**
 * Save facilities to local cache.
 */
export async function cacheFacilities(facilities: Facility[]): Promise<void> {
  try {
    await AsyncStorage.setItem(FACILITIES_KEY, JSON.stringify(facilities));
    await AsyncStorage.setItem(CACHE_TS_FACILITIES, Date.now().toString());
  } catch {
    // Non-critical
  }
}

/**
 * Load cached facilities. Returns null if cache is empty or expired.
 */
export async function getCachedFacilities(): Promise<Facility[] | null> {
  try {
    const ts = await AsyncStorage.getItem(CACHE_TS_FACILITIES);
    if (ts && Date.now() - parseInt(ts, 10) > CACHE_TTL_MS) {
      return null; // Expired
    }
    const raw = await AsyncStorage.getItem(FACILITIES_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ─── Runs ───────────────────────────────────────────────────────

/**
 * Save upcoming runs to local cache.
 */
export async function cacheRuns(runs: Run[]): Promise<void> {
  try {
    await AsyncStorage.setItem(RUNS_KEY, JSON.stringify(runs));
    await AsyncStorage.setItem(CACHE_TS_RUNS, Date.now().toString());
  } catch {
    // Non-critical
  }
}

/**
 * Load cached runs. Returns null if cache is empty or expired.
 */
export async function getCachedRuns(): Promise<Run[] | null> {
  try {
    const ts = await AsyncStorage.getItem(CACHE_TS_RUNS);
    if (ts && Date.now() - parseInt(ts, 10) > CACHE_TTL_MS) {
      return null; // Expired
    }
    const raw = await AsyncStorage.getItem(RUNS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ─── Generic Helpers ────────────────────────────────────────────

/**
 * Clear all offline caches.
 */
export async function clearOfflineCache(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([
      FACILITIES_KEY,
      RUNS_KEY,
      CACHE_TS_FACILITIES,
      CACHE_TS_RUNS,
    ]);
  } catch {
    // Non-critical
  }
}

/**
 * Check if we have any cached data available (regardless of TTL).
 */
export async function hasCachedData(): Promise<boolean> {
  try {
    const fac = await AsyncStorage.getItem(FACILITIES_KEY);
    return fac !== null;
  } catch {
    return false;
  }
}
