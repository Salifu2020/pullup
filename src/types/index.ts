export type SkillLevel = 'beginner' | 'intermediate' | 'advanced' | 'pro';

export interface User {
  id: string;
  email: string;
  name?: string;
  avatar_url?: string;
  skill_level?: SkillLevel;
  reminder_minutes?: number[];
  created_at: string;
}

export interface Facility {
  id: string;
  name: string;
  sport_type: string;
  latitude: number;
  longitude: number;
  address?: string;
  image_url?: string;
  image_urls?: string[]; // Multiple photos for gallery
  description?: string;
  phone?: string;
  website?: string;
  amenities?: string[]; // Array of amenity names (e.g., ["parking", "restrooms", "equipment"])
  operating_hours?: OperatingHours; // Operating hours for each day
  average_rating?: number;
  total_reviews?: number;
  created_at: string;
}

export interface OperatingHours {
  [key: string]: string | null; // Day of week (e.g., "monday", "tuesday") -> "9:00 AM - 5:00 PM" or null for closed
}

export interface FacilityFavorite {
  id: string;
  user_id: string;
  facility_id: string;
  created_at: string;
  facility?: Facility;
}

export interface FacilityReview {
  id: string;
  facility_id: string;
  user_id: string;
  rating: number; // 1-5
  comment?: string;
  created_at: string;
  updated_at: string;
  user?: User;
}

export interface Admin {
  user_id: string;
  created_at: string;
}

export interface Run {
  id: string;
  facility_id: string;
  start_time: string;
  format: string;
  max_players: number;
  created_by: string;
  status: 'active' | 'in_progress' | 'completed' | 'cancelled';
  /** Price in cents to join (e.g. 500 = $5.00). Required for paid runs. */
  price_cents?: number; // Default 500 if not set
  skill_level?: SkillLevel | 'all'; // 'all' means all skill levels welcome
  duration_minutes?: number; // Expected duration in minutes (default: 90)
  tags?: string[]; // Array of tag names (e.g., ['casual', 'beginners-welcome'])
  template_id?: string; // Link to run template if generated from template
  created_at: string;
  facility?: Facility;
  participants?: RunParticipant[];
  template?: RunTemplate; // Template info if this run was generated from a template
}

export type RunTagCategory = 'intensity' | 'skill' | 'social' | 'equipment' | 'special';

export interface RunTagSuggestion {
  id: string;
  tag_name: string;
  display_name: string;
  description?: string;
  icon?: string;
  color: string;
  category: RunTagCategory;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export type RecurrenceType = 'daily' | 'weekly' | 'monthly';

export interface RunTemplate {
  id: string;
  name: string;
  facility_id: string;
  format: string;
  max_players: number;
  start_time: string; // Time of day (HH:MM:SS)
  recurrence_type: RecurrenceType;
  recurrence_days?: number[]; // For weekly: [1,3,5] = Mon, Wed, Fri (0=Sunday, 6=Saturday)
  recurrence_day_of_month?: number; // For monthly: day of month (1-31)
  active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  facility?: Facility;
}

export type CarpoolRole = 'driver' | 'passenger';

export interface RunParticipant {
  id: string;
  run_id: string;
  user_id: string;
  checked_in: boolean;
  joined_at: string;
  reminder_minutes_override?: number[] | null;
  carpool_role?: CarpoolRole | null;
  carpool_seats?: number | null;
  carpool_notes?: string | null;
  user?: User;
}

export type NotificationType =
  | 'run_starting'
  | 'participant_joined'
  | 'run_cancelled'
  | 'check_in_success'
  | 'run_full'
  | 'almost_full'
  | 'comment_reply'
  | 'weather_alert'
  | 'payment_failed'
  | 'payment_refunded'
  | 'payment_disputed'
  | 'friend_hosted_run';

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, any>;
  read: boolean;
  created_at: string;
}

export interface RunMessage {
  id: string;
  run_id: string;
  user_id: string;
  content: string;
  created_at: string;
  removed_at?: string | null;
  user?: User;
}

export interface RunComment {
  id: string;
  run_id: string;
  user_id: string;
  parent_id?: string | null;
  content: string;
  created_at: string;
  updated_at: string;
  removed_at?: string | null;
  removed_by?: string | null;
  user?: User;
}

export interface RunCommentLike {
  id: string;
  comment_id: string;
  user_id: string;
  created_at: string;
}

export interface WaitlistParticipant {
  id: string;
  run_id: string;
  user_id: string;
  position: number;
  created_at: string;
  user?: User;
}

export interface PlayerRating {
  id: string;
  rater_id: string;
  rated_user_id: string;
  run_id: string;
  overall_rating: number;
  sportsmanship_rating?: number | null;
  skill_rating?: number | null;
  punctuality_rating?: number | null;
  comment?: string | null;
  created_at: string;
  updated_at: string;
  rater?: User;
  rated_user?: User;
  run?: Run;
}

export type ConnectionStatus = 'pending' | 'accepted' | 'blocked';

export interface UserConnection {
  id: string;
  user_id: string;
  friend_id: string;
  status: ConnectionStatus;
  created_at: string;
  updated_at: string;
  user?: User; // The user who sent/owns the connection
  friend?: User; // The friend/user being connected to
}

// League types
export type LeagueStatus = 'active' | 'completed' | 'archived' | 'draft';
export type LeagueMemberRole = 'owner' | 'admin' | 'member';
export type LeagueMemberStatus = 'active' | 'inactive' | 'banned' | 'pending';
export type LeagueMatchType = 'regular' | 'playoff' | 'final' | 'friendly';
export type LeagueInviteStatus = 'pending' | 'accepted' | 'declined' | 'expired';

export interface League {
  id: string;
  name: string;
  description?: string;
  sport_type: string;
  image_url?: string;
  
  // Settings
  is_private: boolean;
  max_members: number;
  
  // Scoring
  points_per_win: number;
  points_per_draw: number;
  points_per_loss: number;
  points_per_attendance: number;
  
  // Season
  season_name?: string;
  season_start_date?: string;
  season_end_date?: string;
  
  // Status
  status: LeagueStatus;
  
  // Ownership
  created_by: string;
  created_at: string;
  updated_at: string;
  
  // Relations
  creator?: User;
  members?: LeagueMember[];
  member_count?: number;
}

export interface LeagueMember {
  id: string;
  league_id: string;
  user_id: string;
  role: LeagueMemberRole;
  status: LeagueMemberStatus;
  joined_at: string;
  updated_at: string;
  
  // Relations
  user?: User;
  league?: League;
}

export interface LeagueStanding {
  id: string;
  league_id: string;
  user_id: string;
  
  // Stats
  points: number;
  wins: number;
  draws: number;
  losses: number;
  games_played: number;
  attendance_count: number;
  win_rate: number;
  
  // Ranking
  rank: number;
  previous_rank?: number;
  
  // Season
  season_name?: string;
  
  updated_at: string;
  
  // Relations
  user?: User;
  league?: League;
}

export interface LeagueRun {
  id: string;
  league_id: string;
  run_id: string;
  match_type: LeagueMatchType;
  team_a_score?: number;
  team_b_score?: number;
  created_at: string;
  
  // Relations
  run?: Run;
  league?: League;
}

export interface LeagueInvite {
  id: string;
  league_id: string;
  invited_user_id?: string;
  invite_code?: string;
  status: LeagueInviteStatus;
  invited_by: string;
  expires_at?: string;
  created_at: string;
  
  // Relations
  league?: League;
  invited_user?: User;
  inviter?: User;
}

// Community Guidelines types
export interface GuidelineSection {
  title: string;
  icon: string;
  content: string;
  items: string[];
}

export interface CommunityGuideline {
  id: string;
  version: string;
  title: string;
  content: GuidelineSection[];
  summary?: string;
  is_current: boolean;
  effective_date: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface GuidelineAcknowledgment {
  id: string;
  user_id: string;
  guideline_id: string;
  guideline_version: string;
  acknowledged_at: string;
  ip_address?: string;
  user_agent?: string;
}

// Rain Check types
export type RainCheckAlertType = 'rain' | 'snow' | 'thunderstorm' | 'freezing' | 'severe';
export type RainCheckSeverity = 'low' | 'medium' | 'high';

export interface RainCheckAlert {
  id: string;
  run_id: string;
  user_id: string;
  weather_code: number;
  weather_label: string;
  precipitation_probability?: number;
  temperature_f?: number;
  alert_type: RainCheckAlertType;
  severity: RainCheckSeverity;
  sent_at: string;
  dismissed_at?: string;
}

export interface RainCheckPreferences {
  id: string;
  user_id: string;
  enabled: boolean;
  min_precipitation_threshold: number;
  alert_hours_before: number;
  alert_on_rain: boolean;
  alert_on_snow: boolean;
  alert_on_thunderstorm: boolean;
  alert_on_freezing: boolean;
  created_at: string;
  updated_at: string;
}

// Position types
export type PreferenceLevel = 1 | 2 | 3; // 1 = primary, 2 = secondary, 3 = can play

export interface SportPosition {
  id: string;
  sport_type: string;
  position_name: string;
  position_code: string;
  display_order: number;
  description?: string;
}

export interface UserPosition {
  id: string;
  user_id: string;
  sport_type: string;
  position_id: string;
  preference_level: PreferenceLevel;
  created_at: string;
  updated_at: string;
  
  // Relations
  position?: SportPosition;
}

export interface UserPositionWithDetails extends UserPosition {
  position: SportPosition;
}

// Referral System types
export type ReferralStatus = 'pending' | 'completed' | 'expired' | 'rewarded';
export type ReferralRewardType = 'referrer_bonus' | 'referee_bonus' | 'milestone_bonus';

export interface ReferralCode {
  id: string;
  user_id: string;
  code: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Referral {
  id: string;
  referrer_id: string;
  referred_id: string;
  referral_code_id: string;
  status: ReferralStatus;
  completed_at?: string;
  rewarded_at?: string;
  created_at: string;
  
  // Relations
  referrer?: User;
  referred?: User;
}

export interface ReferralReward {
  id: string;
  user_id: string;
  referral_id?: string;
  reward_type: ReferralRewardType;
  reward_value: number;
  description?: string;
  is_claimed: boolean;
  claimed_at?: string;
  expires_at?: string;
  created_at: string;
}

export interface ReferralMilestone {
  id: string;
  referral_count: number;
  reward_value: number;
  title: string;
  description?: string;
  icon: string;
  is_active: boolean;
  created_at: string;
}

export interface UserReferralStats {
  user_id: string;
  code: string;
  is_active: boolean;
  successful_referrals: number;
  pending_referrals: number;
  total_referrals: number;
  unclaimed_rewards: number;
  total_rewards_earned: number;
}

// Encrypted Data Types
export interface UserEncryptedData {
  id: string;
  user_id: string;
  phone_number_encrypted?: string;
  phone_number_iv?: string;
  address_encrypted?: string;
  address_iv?: string;
  date_of_birth_encrypted?: string;
  date_of_birth_iv?: string;
  emergency_contact_encrypted?: string;
  emergency_contact_iv?: string;
  phone_number_hash?: string;
  encryption_version: number;
  created_at: string;
  updated_at: string;
}

export interface DecryptedUserData {
  phone_number?: string;
  address?: string;
  date_of_birth?: string;
  emergency_contact?: string;
}

// Security Audit Types
export type SecurityEventType =
  | 'auth_login'
  | 'auth_logout'
  | 'auth_failed_login'
  | 'auth_password_change'
  | 'auth_password_reset'
  | 'auth_session_expired'
  | 'data_access'
  | 'data_export'
  | 'data_delete'
  | 'data_encryption'
  | 'data_decryption'
  | 'profile_update'
  | 'sensitive_field_update'
  | 'permission_denied'
  | 'rate_limit_exceeded'
  | 'suspicious_activity'
  | 'account_locked'
  | 'account_unlocked'
  | 'admin_action'
  | 'api_key_used'
  | 'location_access';

export type AuditAction = 
  | 'create' 
  | 'read' 
  | 'update' 
  | 'delete' 
  | 'login' 
  | 'logout' 
  | 'attempt' 
  | 'export'
  | 'deny'
  | 'grant';

export type AuditStatus = 'success' | 'failure' | 'blocked' | 'warning';

export interface SecurityAuditLog {
  id: string;
  event_type: SecurityEventType;
  user_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  resource_type: string | null;
  resource_id: string | null;
  action: AuditAction;
  status: AuditStatus;
  details: Record<string, any> | null;
  created_at: string;
}

// Encryption Key Metadata
export interface EncryptionKeyMetadata {
  id: string;
  key_name: string;
  key_version: number;
  algorithm: string;
  is_active: boolean;
  created_at: string;
  rotated_at?: string;
  expires_at?: string;
}

// Data Retention Policy
export interface DataRetentionPolicy {
  id: string;
  data_type: string;
  retention_days: number;
  delete_action: 'hard_delete' | 'anonymize' | 'archive';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// Facility Notification Preferences
export interface FacilityNotificationPreferences {
  id: string;
  user_id: string;
  facility_id: string;
  notify_new_runs: boolean;
  notify_run_starting: boolean;
  notify_spots_available: boolean;
  created_at: string;
  updated_at: string;
  facility?: Facility;
}

// Facility with extended properties for display
export interface FacilityWithExtras extends Facility {
  distance_miles?: number;
  is_open?: boolean;
  upcoming_runs_count?: number;
  next_run_time?: string;
  next_run_format?: string;
  next_run_player_count?: number;
  next_run_max_players?: number;
}
