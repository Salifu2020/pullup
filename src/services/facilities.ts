import { supabase } from './supabase';
import { Facility } from '../types';

/**
 * Centralized facilities service - consolidates all facility-related queries
 */

// ============================================================================
// Basic CRUD Operations
// ============================================================================

const FACILITY_PAGE_SIZE = 50;

/**
 * Get all facilities ordered by name
 */
export async function getAllFacilities(): Promise<Facility[]> {
  const { data, error } = await supabase
    .from('facilities')
    .select('*')
    .order('name', { ascending: true });

  if (error) throw error;
  return (data || []) as Facility[];
}

/**
 * Get facilities with pagination for performance when facility count grows
 */
export async function getFacilitiesPaginated(
  offset: number = 0,
  limit: number = FACILITY_PAGE_SIZE
): Promise<{ data: Facility[]; hasMore: boolean }> {
  const from = offset;
  const to = offset + limit - 1;
  const { data, error } = await supabase
    .from('facilities')
    .select('*')
    .order('name', { ascending: true })
    .range(from, to);

  if (error) throw error;
  const facilities = (data || []) as Facility[];
  return {
    data: facilities,
    hasMore: facilities.length === limit,
  };
}

export { FACILITY_PAGE_SIZE };

/**
 * Get a single facility by ID
 */
export async function getFacilityById(id: string): Promise<Facility | null> {
  const { data, error } = await supabase
    .from('facilities')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null; // Not found
    throw error;
  }
  return data as Facility;
}

/**
 * Get facilities by sport type
 */
export async function getFacilitiesBySport(sportType: string): Promise<Facility[]> {
  const { data, error } = await supabase
    .from('facilities')
    .select('*')
    .ilike('sport_type', sportType)
    .order('name', { ascending: true });

  if (error) throw error;
  return (data || []) as Facility[];
}

// ============================================================================
// Location-Based Queries
// ============================================================================

/**
 * Get facilities within a radius (using Haversine formula via SQL function)
 * @param lat User's latitude
 * @param lng User's longitude
 * @param radiusMiles Radius in miles (default 25)
 * @returns Facilities sorted by distance
 */
export async function getNearbyFacilities(
  lat: number,
  lng: number,
  radiusMiles: number = 25
): Promise<(Facility & { distance_miles: number })[]> {
  const { data, error } = await supabase.rpc('get_nearby_facilities', {
    user_lat: lat,
    user_lng: lng,
    radius_miles: radiusMiles,
  });

  if (error) {
    console.error('Error fetching nearby facilities:', error);
    // Fallback to client-side filtering if RPC not available
    return getFacilitiesWithClientSideDistance(lat, lng, radiusMiles);
  }

  return data || [];
}

/**
 * Fallback: Calculate distance client-side if SQL function unavailable
 */
async function getFacilitiesWithClientSideDistance(
  lat: number,
  lng: number,
  radiusMiles: number
): Promise<(Facility & { distance_miles: number })[]> {
  const facilities = await getAllFacilities();
  
  const withDistance = facilities.map((f) => ({
    ...f,
    distance_miles: haversineDistance(lat, lng, f.latitude, f.longitude),
  }));

  return withDistance
    .filter((f) => f.distance_miles <= radiusMiles)
    .sort((a, b) => a.distance_miles - b.distance_miles);
}

/**
 * Haversine formula for distance calculation (in miles)
 */
function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 3959; // Earth's radius in miles
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg: number): number {
  return deg * (Math.PI / 180);
}

// ============================================================================
// Operating Hours / "Open Now" Logic
// ============================================================================

/**
 * Check if a facility is currently open based on operating_hours
 */
export function isFacilityOpen(facility: Facility): boolean {
  if (!facility.operating_hours || Object.keys(facility.operating_hours).length === 0) {
    // No hours specified = assume always open
    return true;
  }

  const now = new Date();
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const currentDay = dayNames[now.getDay()];
  const hoursString = facility.operating_hours[currentDay];

  if (!hoursString || hoursString.toLowerCase() === 'closed') {
    return false;
  }

  return isWithinHours(hoursString, now);
}

/**
 * Parse hours string like "9:00 AM - 5:00 PM" and check if current time is within
 */
function isWithinHours(hoursString: string, now: Date): boolean {
  try {
    // Handle "24 hours" or "Open 24 hours"
    if (hoursString.toLowerCase().includes('24 hour')) {
      return true;
    }

    // Parse "9:00 AM - 5:00 PM" format
    const parts = hoursString.split('-').map((s) => s.trim());
    if (parts.length !== 2) return true; // Can't parse, assume open

    const openTime = parseTime(parts[0]);
    const closeTime = parseTime(parts[1]);

    if (openTime === null || closeTime === null) return true;

    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    // Handle overnight hours (e.g., 10 PM - 2 AM)
    if (closeTime < openTime) {
      return currentMinutes >= openTime || currentMinutes < closeTime;
    }

    return currentMinutes >= openTime && currentMinutes < closeTime;
  } catch {
    return true; // On error, assume open
  }
}

/**
 * Parse time string like "9:00 AM" or "5:00 PM" to minutes since midnight
 */
function parseTime(timeStr: string): number | null {
  try {
    const normalized = timeStr.toUpperCase().trim();
    const match = normalized.match(/(\d{1,2}):?(\d{2})?\s*(AM|PM)?/);
    
    if (!match) return null;

    let hours = parseInt(match[1], 10);
    const minutes = match[2] ? parseInt(match[2], 10) : 0;
    const period = match[3];

    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;

    return hours * 60 + minutes;
  } catch {
    return null;
  }
}

/**
 * Get human-readable open/close status for display (e.g. "Open now", "Closes in 45 min", "Opens in 2 hr")
 */
export function getOpenCloseStatus(
  facility: Facility
): { status: 'open' | 'closed'; label: string } {
  if (!facility.operating_hours || Object.keys(facility.operating_hours).length === 0) {
    return { status: 'open', label: 'Open' };
  }

  const now = new Date();
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const currentDay = dayNames[now.getDay()];
  const hoursString = facility.operating_hours[currentDay];

  if (!hoursString || hoursString.toLowerCase() === 'closed') {
    const nextOpen = getNextOpenTime(facility, now);
    if (nextOpen) {
      const mins = Math.round((nextOpen.getTime() - now.getTime()) / 60000);
      if (mins <= 60) return { status: 'closed', label: `Opens in ${mins} min` };
      const hrs = Math.round(mins / 60);
      return { status: 'closed', label: `Opens in ${hrs} hr${hrs !== 1 ? 's' : ''}` };
    }
    return { status: 'closed', label: 'Closed' };
  }

  if (hoursString.toLowerCase().includes('24 hour')) {
    return { status: 'open', label: 'Open 24 hours' };
  }

  const parts = hoursString.split('-').map((s) => s.trim());
  if (parts.length !== 2) return { status: 'open', label: 'Open now' };

  const openTime = parseTime(parts[0]);
  const closeTime = parseTime(parts[1]);
  if (openTime === null || closeTime === null) return { status: 'open', label: 'Open now' };

  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  if (closeTime < openTime) {
    // Overnight: open if current >= open OR current < close
    const isOpen = currentMinutes >= openTime || currentMinutes < closeTime;
    if (isOpen) {
      const minsUntilClose = currentMinutes >= openTime
        ? (24 * 60 - currentMinutes) + closeTime
        : closeTime - currentMinutes;
      if (minsUntilClose <= 60) return { status: 'open', label: `Closes in ${minsUntilClose} min` };
      const hrs = Math.round(minsUntilClose / 60);
      return { status: 'open', label: `Closes in ${hrs} hr${hrs !== 1 ? 's' : ''}` };
    }
  } else {
    const isOpen = currentMinutes >= openTime && currentMinutes < closeTime;
    if (isOpen) {
      const minsUntilClose = closeTime - currentMinutes;
      if (minsUntilClose <= 30) return { status: 'open', label: 'Closing soon' };
      if (minsUntilClose <= 60) return { status: 'open', label: `Closes in ${minsUntilClose} min` };
      const hrs = Math.round(minsUntilClose / 60);
      return { status: 'open', label: `Closes in ${hrs} hr${hrs !== 1 ? 's' : ''}` };
    }
  }

  const nextOpen = getNextOpenTime(facility, now);
  if (nextOpen) {
    const mins = Math.round((nextOpen.getTime() - now.getTime()) / 60000);
    if (mins <= 60) return { status: 'closed', label: `Opens in ${mins} min` };
    const hrs = Math.round(mins / 60);
    return { status: 'closed', label: `Opens in ${hrs} hr${hrs !== 1 ? 's' : ''}` };
  }
  return { status: 'closed', label: 'Closed' };
}

function getNextOpenTime(facility: Facility, from: Date): Date | null {
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let d = 0; d < 8; d++) {
    const checkDate = new Date(from);
    checkDate.setDate(checkDate.getDate() + d);
    const dayName = dayNames[checkDate.getDay()];
    const hoursString = facility.operating_hours?.[dayName];
    if (!hoursString || hoursString.toLowerCase() === 'closed') continue;

    if (hoursString.toLowerCase().includes('24 hour')) {
      return d === 0 ? from : checkDate;
    }
    const parts = hoursString.split('-').map((s) => s.trim());
    if (parts.length !== 2) return d === 0 ? from : checkDate;

    const openTime = parseTime(parts[0]);
    if (openTime === null) continue;

    const openDate = new Date(checkDate);
    openDate.setHours(Math.floor(openTime / 60), openTime % 60, 0, 0);
    if (openDate > from) return openDate;
  }
  return null;
}

/**
 * Get facilities filtered by "open now"
 */
export async function getOpenFacilities(): Promise<Facility[]> {
  const facilities = await getAllFacilities();
  return facilities.filter(isFacilityOpen);
}

/**
 * Get facilities with open status included
 */
export async function getFacilitiesWithOpenStatus(): Promise<(Facility & { is_open: boolean })[]> {
  const facilities = await getAllFacilities();
  return facilities.map((f) => ({
    ...f,
    is_open: isFacilityOpen(f),
  }));
}

// ============================================================================
// Run Count / Activity Queries
// ============================================================================

/**
 * Get upcoming run counts for all facilities
 */
export async function getFacilityRunCounts(): Promise<Record<string, number>> {
  const { counts } = await getFacilityUpcomingSummary();
  return counts;
}

export interface FacilityNextRun {
  start_time: string;
  format: string;
  max_players: number;
  player_count: number;
}

/**
 * Upcoming counts + earliest next run (format + fill) per facility.
 */
export async function getFacilityUpcomingSummary(): Promise<{
  counts: Record<string, number>;
  nextByFacility: Record<string, FacilityNextRun>;
}> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('runs')
    .select('facility_id, start_time, format, max_players, participants:run_participants(id)')
    .gte('start_time', now)
    .neq('status', 'cancelled')
    .order('start_time', { ascending: true });

  if (error) throw error;

  const counts: Record<string, number> = {};
  const nextByFacility: Record<string, FacilityNextRun> = {};

  (data || []).forEach((r: any) => {
    const fid = r?.facility_id as string | undefined;
    if (!fid) return;
    counts[fid] = (counts[fid] || 0) + 1;
    if (nextByFacility[fid]) return;
    const playerCount = Array.isArray(r.participants) ? r.participants.length : 0;
    nextByFacility[fid] = {
      start_time: r.start_time,
      format: typeof r.format === 'string' ? r.format : 'Pickup',
      max_players: typeof r.max_players === 'number' ? r.max_players : 0,
      player_count: playerCount,
    };
  });

  return { counts, nextByFacility };
}

/**
 * Get the next run time for each facility
 */
export async function getNextRunTimes(): Promise<Record<string, string>> {
  const { nextByFacility } = await getFacilityUpcomingSummary();
  const nextRuns: Record<string, string> = {};
  Object.entries(nextByFacility).forEach(([id, run]) => {
    nextRuns[id] = run.start_time;
  });
  return nextRuns;
}

// ============================================================================
// Search & Filter
// ============================================================================

export interface FacilitySearchOptions {
  query?: string;
  sportTypes?: string[];
  amenities?: string[];
  minRating?: number;
  openNow?: boolean;
  lat?: number;
  lng?: number;
  radiusMiles?: number;
}

/**
 * Advanced facility search with multiple filters
 */
export async function searchFacilities(
  options: FacilitySearchOptions
): Promise<(Facility & { distance_miles?: number; is_open?: boolean })[]> {
  let facilities: (Facility & { distance_miles?: number })[];

  // Start with location-based or all facilities
  if (options.lat !== undefined && options.lng !== undefined) {
    facilities = await getNearbyFacilities(
      options.lat,
      options.lng,
      options.radiusMiles || 50
    );
  } else {
    const allFacilities = await getAllFacilities();
    facilities = allFacilities.map((f) => ({ ...f, distance_miles: undefined }));
  }

  // Apply filters
  let filtered = facilities;

  // Text search
  if (options.query) {
    const q = options.query.toLowerCase();
    filtered = filtered.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.sport_type.toLowerCase().includes(q) ||
        (f.address || '').toLowerCase().includes(q)
    );
  }

  // Sport type filter
  if (options.sportTypes && options.sportTypes.length > 0) {
    const types = new Set(options.sportTypes.map((s) => s.toLowerCase()));
    filtered = filtered.filter((f) => types.has(f.sport_type.toLowerCase()));
  }

  // Amenities filter
  if (options.amenities && options.amenities.length > 0) {
    const requiredAmenities = new Set(options.amenities.map((a) => a.toLowerCase()));
    filtered = filtered.filter((f) => {
      if (!f.amenities || f.amenities.length === 0) return false;
      const facilityAmenities = new Set(f.amenities.map((a) => a.toLowerCase()));
      return [...requiredAmenities].every((a) => facilityAmenities.has(a));
    });
  }

  // Rating filter
  if (options.minRating !== undefined) {
    filtered = filtered.filter(
      (f) => f.average_rating && f.average_rating >= options.minRating!
    );
  }

  // Open now filter
  if (options.openNow) {
    filtered = filtered.filter(isFacilityOpen);
  }

  // Add open status to results
  return filtered.map((f) => ({
    ...f,
    is_open: isFacilityOpen(f),
  }));
}

// ============================================================================
// Popular / Trending Facilities
// ============================================================================

/**
 * Get most popular facilities based on upcoming run count
 */
export async function getPopularFacilities(limit: number = 10): Promise<Facility[]> {
  const runCounts = await getFacilityRunCounts();
  const facilities = await getAllFacilities();

  // Sort by run count descending
  return facilities
    .map((f) => ({ ...f, runCount: runCounts[f.id] || 0 }))
    .sort((a, b) => b.runCount - a.runCount)
    .slice(0, limit);
}

/**
 * Get top-rated facilities
 */
export async function getTopRatedFacilities(
  minReviews: number = 3,
  limit: number = 10
): Promise<Facility[]> {
  const { data, error } = await supabase
    .from('facilities')
    .select('*')
    .gte('total_reviews', minReviews)
    .order('average_rating', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data || []) as Facility[];
}
