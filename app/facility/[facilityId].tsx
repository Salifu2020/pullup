import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SectionList,
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Linking,
  Platform,
  TextInput,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker } from 'react-native-maps';
import { Facility, Run } from '../../src/types';
import { supabase } from '../../src/services/supabase';
import { useAuth } from '../../src/contexts/AuthContext';
import { isFacilityFavorited, toggleFavorite } from '../../src/services/facilityFavorites';
import { getFacilityReviews, getUserReview, upsertReview } from '../../src/services/facilityReviews';
import { successHaptic, mediumHaptic } from '../../src/utils/haptics';
import { FacilityReview, WaitlistParticipant } from '../../src/types';
import { isUserOnWaitlist, joinWaitlist, leaveWaitlist } from '../../src/services/runWaitlist';
import { getUserReminderMinutes } from '../../src/services/runReminders';
import { cancelAllRunNotifications, scheduleRunReminderNotifications } from '../../src/services/notifications';
import { getFriendsGoingToRun, getFriends } from '../../src/services/userConnections';
import {
  generateDateFilters,
  filterRunsByDateTime,
  isSameDay,
  type TimeFilterOption,
  getTimeFilterLabel,
} from '../../src/utils/dateFilters';
import {
  getRunStatus,
  getRunStatusInfo,
  getSpotsLeftMessage,
  formatCountdown,
} from '../../src/utils/runStatus';
import { useCountdown } from '../../src/hooks/useCountdown';
import { shareRun } from '../../src/utils/shareRun';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { WeatherBadge } from '../../src/components/WeatherBadge';

export default function FacilityScreen() {
  const { facilityId } = useLocalSearchParams<{ facilityId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [facility, setFacility] = useState<Facility | null>(null);
  const [allRuns, setAllRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [timeFilter, setTimeFilter] = useState<TimeFilterOption>('all');
  const [friendsFilter, setFriendsFilter] = useState(false);
  const [friends, setFriends] = useState<string[]>([]); // Friend user IDs
  const [isFavorited, setIsFavorited] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [reviews, setReviews] = useState<FacilityReview[]>([]);
  const [userReview, setUserReview] = useState<FacilityReview | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const runsListRef = useRef<SectionList<any> | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  useEffect(() => {
    if (!facilityId) return;
    fetchAll();
    checkAdmin();
    if (user) {
      fetchFriends();
    }

    const runsSub = supabase
      .channel(`facility_${facilityId}_runs`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'runs' },
        (payload) => {
          const row: any = payload.new ?? payload.old;
          if (row?.facility_id === facilityId) fetchRuns();
        }
      )
      .subscribe();

    const participantsSub = supabase
      .channel(`facility_${facilityId}_participants`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'run_participants' },
        () => fetchRuns()
      )
      .subscribe();

    return () => {
      runsSub.unsubscribe();
      participantsSub.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facilityId]);

  const checkAdmin = async () => {
    try {
      const { data } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', (await supabase.auth.getUser()).data.user?.id)
        .maybeSingle();
      setIsAdmin(!!data);
    } catch {
      setIsAdmin(false);
    }
  };

  const fetchAll = async () => {
    await Promise.all([fetchFacility(), fetchRuns(), fetchFavoriteStatus(), fetchReviews()]);
    setLoading(false);
    setRefreshing(false);
  };

  const fetchFavoriteStatus = async () => {
    if (!user || !facilityId) return;
    try {
      const favorited = await isFacilityFavorited(user.id, facilityId);
      setIsFavorited(favorited);
    } catch (error) {
      console.error('Error fetching favorite status:', error);
    }
  };

  const fetchReviews = async () => {
    if (!facilityId) return;
    try {
      const facilityReviews = await getFacilityReviews(facilityId);
      setReviews(facilityReviews);
      
      if (user) {
        const review = await getUserReview(user.id, facilityId);
        setUserReview(review);
      }
    } catch (error) {
      console.error('Error fetching reviews:', error);
    }
  };

  const handleToggleFavorite = async () => {
    if (!user || !facilityId) {
      Alert.alert('Sign in required', 'Please sign in to favorite facilities.');
      return;
    }
    // Optimistic update
    mediumHaptic();
    const previousState = isFavorited;
    setIsFavorited(!isFavorited);
    try {
      await toggleFavorite(user.id, facilityId);
      successHaptic();
    } catch (error) {
      // Revert on error
      setIsFavorited(previousState);
      console.error('Error toggling favorite:', error);
      Alert.alert('Error', 'Failed to update favorite status.');
    }
  };

  const openDirections = () => {
    if (!facility) return;
    const { latitude, longitude } = facility;
    const url = Platform.select({
      ios: `maps://maps.apple.com/?daddr=${latitude},${longitude}`,
      android: `google.navigation:q=${latitude},${longitude}`,
    });
    
    if (url) {
      Linking.openURL(url).catch(() => {
        // Fallback to web maps
        const webUrl = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
        Linking.openURL(webUrl);
      });
    }
  };

  const handleSubmitReview = async () => {
    if (!user || !facilityId) {
      Alert.alert('Sign in required', 'Please sign in to submit a review.');
      return;
    }
    setSubmittingReview(true);
    try {
      await upsertReview(facilityId, user.id, reviewRating, reviewComment);
      await fetchReviews();
      setShowReviewModal(false);
      setReviewComment('');
      setReviewRating(5);
      Alert.alert('Success', 'Review submitted successfully!');
    } catch (error) {
      console.error('Error submitting review:', error);
      Alert.alert('Error', 'Failed to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const fetchFacility = async () => {
    try {
      const { data, error } = await supabase
        .from('facilities')
        .select('*')
        .eq('id', facilityId)
        .single();
      if (error) throw error;
      setFacility(data as Facility);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', 'Failed to load facility');
    }
  };

  const fetchRuns = async () => {
    try {
      const { data, error } = await supabase
        .from('runs')
        .select(
          `
          *,
          facility:facilities(*),
          participants:run_participants(*)
        `
        )
        .eq('facility_id', facilityId)
        .eq('status', 'active')
        .gte('start_time', new Date().toISOString())
        .order('start_time', { ascending: true });

      if (error) throw error;

      const transformed: Run[] = (data || []).map((r: any) => ({
        ...r,
        facility: r.facility,
        participants: r.participants || [],
      }));
      setAllRuns(transformed);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', 'Failed to load runs');
    }
  };

  const fetchFriends = async () => {
    if (!user) return;
    try {
      const friendsList = await getFriends(user.id);
      setFriends(friendsList.map(f => f.id));
    } catch (error: any) {
      console.error('Error fetching friends:', error);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchAll();
    if (user) {
      fetchFriends();
    }
  };

  // Filter runs based on selected date, time, and friends
  const filteredRuns = useMemo(() => {
    let runs = filterRunsByDateTime(allRuns, selectedDate, timeFilter);
    
    if (friendsFilter && friends.length > 0) {
      runs = runs.filter(run => {
        const participantIds = run.participants?.map(p => p.user_id) || [];
        return participantIds.some(id => friends.includes(id));
      });
    }
    
    return runs;
  }, [allRuns, selectedDate, timeFilter, friendsFilter, friends]);

  // Generate date filter options
  const dateFilters = useMemo(() => generateDateFilters(7), []);
  const dateFiltersWithAll = useMemo(
    () => [{ label: 'All', date: null as Date | null }, ...dateFilters],
    [dateFilters]
  );

  const header = useMemo(() => {
    if (!facility) return null;
    
    const amenityIcons: { [key: string]: string } = {
      parking: 'car-outline',
      restrooms: 'business-outline',
      restroom: 'business-outline',
      equipment: 'basketball-outline',
      water: 'water-outline',
      lighting: 'bulb-outline',
      seating: 'people-outline',
    };

    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    const dayLabels: { [key: string]: string } = {
      monday: 'Mon',
      tuesday: 'Tue',
      wednesday: 'Wed',
      thursday: 'Thu',
      friday: 'Fri',
      saturday: 'Sat',
      sunday: 'Sun',
    };

    return (
      <View>
        {showMap ? (
          <View style={styles.mapContainer}>
            <MapView
              style={styles.map}
              initialRegion={{
                latitude: facility.latitude,
                longitude: facility.longitude,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
              }}
            >
              <Marker
                coordinate={{
                  latitude: facility.latitude,
                  longitude: facility.longitude,
                }}
                title={facility.name}
              />
            </MapView>
            <TouchableOpacity
              style={styles.mapToggle}
              onPress={() => setShowMap(false)}
            >
              <Ionicons name="image-outline" size={20} color="#fff" />
              <Text style={styles.mapToggleText}>Show Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.directionsButton}
              onPress={openDirections}
            >
              <Ionicons name="navigate" size={20} color="#fff" />
              <Text style={styles.directionsButtonText}>Directions</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {facility.image_url ? (
              <View>
                <Image 
                  source={{ uri: facility.image_url }} 
                  style={styles.facilityImage}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={200}
                  placeholder={{ blurhash: 'LGF5]+Yk^6#M@-5c,1J5@[or[Q6.' }}
                  onError={(error) => {
                    console.error('Image load error for facility:', facility.name, 'URL:', facility.image_url, 'Error:', error);
                  }}
                />
                <TouchableOpacity
                  style={styles.mapToggle}
                  onPress={() => setShowMap(true)}
                >
                  <Ionicons name="map-outline" size={20} color="#fff" />
                  <Text style={styles.mapToggleText}>Show Map</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.facilityImagePlaceholder}>
                <Ionicons name="image-outline" size={50} color="rgba(255,255,255,0.3)" />
                <TouchableOpacity
                  style={styles.mapToggle}
                  onPress={() => setShowMap(true)}
                >
                  <Ionicons name="map-outline" size={20} color="#fff" />
                  <Text style={styles.mapToggleText}>Show Map</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
        
        <View style={styles.facilityHeader}>
          <View style={styles.facilityHeaderTop}>
            <View style={styles.facilityHeaderLeft}>
              <Text style={styles.name}>{facility.name}</Text>
              <View style={styles.ratingContainer}>
                {facility.average_rating && facility.average_rating > 0 ? (
                  <>
                    <Ionicons name="star" size={16} color="#FFD700" />
                    <Text style={styles.ratingText}>
                      {facility.average_rating.toFixed(1)}
                    </Text>
                    {facility.total_reviews && facility.total_reviews > 0 && (
                      <Text style={styles.reviewCount}>
                        ({facility.total_reviews})
                      </Text>
                    )}
                  </>
                ) : (
                  <Text style={styles.noRatingText}>No ratings yet</Text>
                )}
              </View>
            </View>
            {user && (
              <TouchableOpacity
                style={styles.favoriteButton}
                onPress={handleToggleFavorite}
              >
                <Ionicons
                  name={isFavorited ? 'heart' : 'heart-outline'}
                  size={24}
                  color={isFavorited ? '#FF3B30' : '#fff'}
                />
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.sub}>
            {facility.sport_type}
            {facility.address ? ` • ${facility.address}` : ''}
          </Text>
          
          {/* Amenities */}
          {facility.amenities && facility.amenities.length > 0 && (
            <View style={styles.amenitiesContainer}>
              <Text style={styles.sectionTitle}>Amenities</Text>
              <View style={styles.amenitiesList}>
                {facility.amenities.map((amenity, index) => (
                  <View key={index} style={styles.amenityItem}>
                    <Ionicons
                      name={amenityIcons[amenity.toLowerCase()] || 'checkmark-circle-outline'}
                      size={16}
                      color="#34C759"
                    />
                    <Text style={styles.amenityText}>
                      {`${amenity.charAt(0).toUpperCase()}${amenity.slice(1)}`}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Operating Hours */}
          {facility.operating_hours && Object.keys(facility.operating_hours).length > 0 && (
            <View style={styles.operatingHoursContainer}>
              <Text style={styles.sectionTitle}>Operating Hours</Text>
              {days.map((day) => {
                const hours = facility.operating_hours?.[day];
                if (!hours) return null;
                return (
                  <View key={day} style={styles.hoursRow}>
                    <Text style={styles.hoursDay}>{dayLabels[day]}</Text>
                    <Text style={styles.hoursTime}>{hours}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
    );
  }, [facility, isFavorited, showMap, reviews, user]);

  const RunCard = ({ item, onJoinOrLeave }: { item: Run; onJoinOrLeave: () => void }) => {
    const { user } = useAuth();
    const [isJoined, setIsJoined] = useState(false);
    const [joining, setJoining] = useState(false);
    const [waitlistStatus, setWaitlistStatus] = useState<WaitlistParticipant | null>(null);
    const [waitlistLoading, setWaitlistLoading] = useState(false);
    const playerCount = item.participants?.length || 0;
    const start = new Date(item.start_time);
    const time = start.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    const dateLabel = start.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

    const status = getRunStatus(item);
    const statusInfo = getRunStatusInfo(status);
    const spotsLeftMessage = getSpotsLeftMessage(item);
    const timeUntil = useCountdown(item.start_time);
    const countdown = timeUntil ? formatCountdown(timeUntil) : null;

    // Check if user is already joined
    useEffect(() => {
      if (user && item.participants) {
        const participant = item.participants.find((p: any) => p.user_id === user.id);
        setIsJoined(!!participant);
      }
    }, [user, item.participants]);

    // Check waitlist status
    useEffect(() => {
      if (user && item.id) {
        isUserOnWaitlist(item.id, user.id).then(setWaitlistStatus).catch(() => {
          setWaitlistStatus(null);
        });
      }
    }, [user, item.id]);

    const handleJoin = async () => {
      if (!user || !item) return;
      if (isJoined) return;
      if (status === 'full' || status === 'cancelled') return;

      setJoining(true);
      mediumHaptic();
      try {
        const { error } = await supabase.from('run_participants').insert({
          run_id: item.id,
          user_id: user.id,
          checked_in: false,
        });

        if (error) throw error;

        setIsJoined(true);
        successHaptic();
        
        // Remove from waitlist if they were on it
        if (waitlistStatus) {
          await leaveWaitlist(item.id, user.id);
          setWaitlistStatus(null);
        }
        
        // Refresh runs to update participant count
        onJoinOrLeave();

        // Schedule reminders for this run
        if (facility) {
          const startTime = new Date(item.start_time);
          const runTitle = `${facility.name} - ${item.format}`;
          const minutes = await getUserReminderMinutes(user.id);
          await cancelAllRunNotifications(item.id);
          await scheduleRunReminderNotifications(item.id, runTitle, startTime, minutes);
        }
      } catch (e: any) {
        console.error('Error joining run:', e);
        Alert.alert('Error', e.message || 'Failed to join game');
      } finally {
        setJoining(false);
      }
    };

    const handleLeave = async () => {
      if (!user || !item) return;
      if (!isJoined) return;

      setJoining(true);
      mediumHaptic();
      try {
        const { error } = await supabase
          .from('run_participants')
          .delete()
          .eq('run_id', item.id)
          .eq('user_id', user.id);

        if (error) throw error;

        setIsJoined(false);
        successHaptic();
        
        // Refresh runs to update participant count
        onJoinOrLeave();

        // Cancel any scheduled reminders for this run
        await cancelAllRunNotifications(item.id);
      } catch (e: any) {
        console.error('Error leaving run:', e);
        Alert.alert('Error', e.message || 'Failed to leave game');
      } finally {
        setJoining(false);
      }
    };

    const handleJoinWaitlist = async () => {
      if (!user || !item) return;
      if (waitlistStatus) return;
      
      setWaitlistLoading(true);
      mediumHaptic();
      try {
        const waitlistEntry = await joinWaitlist(item.id, user.id);
        setWaitlistStatus(waitlistEntry);
        successHaptic();
        Alert.alert(
          'Added to Waitlist',
          `You're #${waitlistEntry.position} on the waitlist. You'll be notified if a spot opens up!`
        );
      } catch (e: any) {
        console.error('Error joining waitlist:', e);
        Alert.alert('Error', e.message || 'Failed to join waitlist');
      } finally {
        setWaitlistLoading(false);
      }
    };

    const handleLeaveWaitlist = async () => {
      if (!user || !item || !waitlistStatus) return;
      
      setWaitlistLoading(true);
      mediumHaptic();
      try {
        await leaveWaitlist(item.id, user.id);
        setWaitlistStatus(null);
        successHaptic();
      } catch (e: any) {
        console.error('Error leaving waitlist:', e);
        Alert.alert('Error', e.message || 'Failed to leave waitlist');
      } finally {
        setWaitlistLoading(false);
      }
    };

    const handleShare = async () => {
      if (!facility) return;
      try {
        await shareRun({
          run: item,
          facilityName: facility.name || 'Unknown Facility',
          address: facility.address || undefined,
        });
        mediumHaptic();
      } catch (error: any) {
        console.error('Error sharing run:', error);
        Alert.alert('Error', 'Failed to share run.');
      }
    };

    return (
      <View style={styles.runCard}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() =>
            router.push({ pathname: '/run-details', params: { runId: item.id } })
          }
        >
          <View style={styles.runTop}>
            <View style={styles.runTopLeft}>
              <View style={styles.runFormatRow}>
                <Text style={styles.runFormat}>{item.format}</Text>
                {item.template_id && (
                  <View style={styles.templateBadge}>
                    <Ionicons name="repeat" size={10} color="#AF52DE" />
                    <Text style={styles.templateBadgeText}>Recurring</Text>
                  </View>
                )}
              </View>
              <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
                <Ionicons name={statusInfo.icon as any} size={12} color={statusInfo.color} />
                <Text style={[styles.statusText, { color: statusInfo.color }]}>
                  {statusInfo.label}
                </Text>
              </View>
            </View>
            <View style={styles.runTopRight}>
              <Text style={styles.runPlayers}>
                {`${playerCount}/${item.max_players} going`}
              </Text>
              <TouchableOpacity onPress={handleShare} style={styles.shareRunButton}>
                <Ionicons name="share-outline" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
          <Text style={styles.runTime}>
            {dateLabel} • {time}
          </Text>
          {facility ? (
            <View style={styles.weatherBadgeRow}>
              <WeatherBadge
                lat={facility.latitude}
                lon={facility.longitude}
                timeISO={item.start_time}
                size="sm"
                showPrecip
              />
            </View>
          ) : null}
          {status === 'upcoming' && countdown && timeUntil && timeUntil.totalSeconds > 0 && (
            <View style={styles.countdownContainer}>
              <Ionicons name="time-outline" size={14} color="#5ac8fa" />
              <Text style={styles.countdownText}>Starts in {countdown}</Text>
            </View>
          )}
          {spotsLeftMessage && (
            <View style={styles.warningContainer}>
              <Ionicons name="warning" size={14} color="#FF9500" />
              <Text style={styles.warningText}>{spotsLeftMessage}</Text>
            </View>
          )}
        </TouchableOpacity>
        
        {/* Join Game Button */}
        {user && (
          <View style={styles.joinButtonContainer}>
            {isJoined ? (
              <TouchableOpacity
                style={[styles.joinButton, styles.leaveButton]}
                onPress={handleLeave}
                disabled={joining || status === 'cancelled'}
              >
                {joining ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#fff" />
                    <Text style={styles.joinButtonText}>Joined</Text>
                  </>
                )}
              </TouchableOpacity>
            ) : status === 'full' ? (
              waitlistStatus ? (
                <TouchableOpacity
                  style={[styles.joinButton, styles.waitlistButton]}
                  onPress={handleLeaveWaitlist}
                  disabled={waitlistLoading}
                >
                  {waitlistLoading ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="time-outline" size={16} color="#fff" />
                      <Text style={styles.joinButtonText}>Waitlist #{waitlistStatus.position}</Text>
                      <Ionicons name="close-circle" size={16} color="#fff" />
                    </>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.joinButton, styles.waitlistButton]}
                  onPress={handleJoinWaitlist}
                  disabled={waitlistLoading}
                >
                  {waitlistLoading ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="time-outline" size={16} color="#fff" />
                      <Text style={styles.joinButtonText}>Join Waitlist</Text>
                    </>
                  )}
                </TouchableOpacity>
              )
            ) : status === 'cancelled' ? (
              <View style={[styles.joinButton, styles.cancelledButton]}>
                <Ionicons name="close-circle" size={18} color="#fff" />
                <Text style={styles.joinButtonText}>Cancelled</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.joinButton}
                onPress={handleJoin}
                disabled={joining}
              >
                {joining ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name="add-circle" size={18} color="#fff" />
                    <Text style={styles.joinButtonText}>Join Game</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  type RunListItem =
    | { kind: 'run'; run: Run }
    | { kind: 'empty'; key: string; message: string };

  const runSections = useMemo(() => {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const endOfWeek = new Date(now);
    endOfWeek.setDate(now.getDate() + 7);

    const makeEmpty = (key: string, message: string): RunListItem => ({ kind: 'empty', key, message });
    const wrap = (run: Run): RunListItem => ({ kind: 'run', run });

    // If user selected a specific day, show a single section for that day.
    if (selectedDate) {
      const title = selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
      const data = filteredRuns.length > 0 ? filteredRuns.map(wrap) : [makeEmpty('empty-selected', 'No runs for this day.')];
      return [{ title, data }];
    }

    // Otherwise, group by day buckets (always show Today/Tomorrow/This Week headers).
    const todayRuns = filteredRuns.filter((r) => isSameDay(new Date(r.start_time), now));
    const tomorrowRuns = filteredRuns.filter((r) => isSameDay(new Date(r.start_time), tomorrow));
    const thisWeekRuns = filteredRuns.filter((r) => {
      const d = new Date(r.start_time);
      const isToday = isSameDay(d, now);
      const isTom = isSameDay(d, tomorrow);
      return !isToday && !isTom && d <= endOfWeek;
    });
    const laterRuns = filteredRuns.filter((r) => new Date(r.start_time) > endOfWeek);

    const sections: { title: string; data: RunListItem[] }[] = [
      {
        title: 'Today',
        data: todayRuns.length > 0 ? todayRuns.map(wrap) : [makeEmpty('empty-today', 'No runs today.')],
      },
      {
        title: 'Tomorrow',
        data: tomorrowRuns.length > 0 ? tomorrowRuns.map(wrap) : [makeEmpty('empty-tomorrow', 'No runs tomorrow.')],
      },
      {
        title: 'This Week',
        data: thisWeekRuns.length > 0 ? thisWeekRuns.map(wrap) : [makeEmpty('empty-week', 'No more runs this week.')],
      },
    ];

    if (laterRuns.length > 0) {
      sections.push({ title: 'Later', data: laterRuns.map(wrap) });
    }

    return sections;
  }, [filteredRuns, selectedDate]);

  const renderRunItem = ({ item }: { item: RunListItem }) => {
    if (item.kind === 'empty') {
      return (
        <View style={styles.sectionEmptyRow}>
          <Text style={styles.sectionEmptyText}>{item.message}</Text>
        </View>
      );
    }
    return <RunCard item={item.run} onJoinOrLeave={fetchRuns} />;
  };

  const runsFooter = () => {
    if (reviews.length === 0) return null;
    return (
      <View style={styles.reviewsSection}>
        <Text style={styles.reviewsSectionTitle}>Reviews</Text>
        {reviews.map((review) => (
          <View key={review.id} style={styles.reviewCard}>
            <View style={styles.reviewHeader}>
              <Text style={styles.reviewAuthor}>{review.user?.name || 'Anonymous'}</Text>
              <View style={styles.reviewRating}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Ionicons
                    key={star}
                    name={star <= review.rating ? 'star' : 'star-outline'}
                    size={14}
                    color="#FFD700"
                  />
                ))}
              </View>
            </View>
            {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
            <Text style={styles.reviewDate}>{new Date(review.created_at).toLocaleDateString()}</Text>
          </View>
        ))}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Facility</Text>
        <View style={styles.topBarRight}>
          {user && (
            <TouchableOpacity
              onPress={() => setShowReviewModal(true)}
              style={styles.reviewButton}
            >
              <Ionicons name="star-outline" size={20} color="#fff" />
            </TouchableOpacity>
          )}
          {isAdmin ? (
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/admin/add-run',
                  params: { facilityId: facility?.id },
                })
              }
              style={styles.adminBtn}
            >
              <Ionicons name="add" size={18} color="#0b1220" />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>
      </View>

      {/* Sticky Filters */}
      <View style={styles.stickyFilters}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dateFiltersContainer}
        >
          {dateFiltersWithAll.map((filter) => {
            const isSelected =
              filter.date === null ? selectedDate === null : !!(selectedDate && isSameDay(filter.date, selectedDate));
            return (
              <TouchableOpacity
                key={filter.label}
                style={[styles.dateChip, isSelected && styles.dateChipSelected]}
                onPress={() => setSelectedDate(filter.date)}
              >
                <Text style={[styles.dateChipText, isSelected && styles.dateChipTextSelected]}>
                  {filter.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.timeFiltersContainer}>
          {(['all', 'morning', 'afternoon', 'evening'] as TimeFilterOption[]).map((filter) => {
            const isSelected = timeFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                style={[styles.timeChip, isSelected && styles.timeChipSelected]}
                onPress={() => setTimeFilter(filter)}
              >
                <Text style={[styles.timeChipText, isSelected && styles.timeChipTextSelected]}>
                  {filter === 'all' ? 'All' : `${filter.charAt(0).toUpperCase()}${filter.slice(1)}`}
                </Text>
              </TouchableOpacity>
            );
          })}
          {friends.length > 0 ? (
            <TouchableOpacity
              style={[styles.timeChip, friendsFilter && styles.timeChipSelected]}
              onPress={() => {
                mediumHaptic();
                setFriendsFilter(!friendsFilter);
              }}
            >
              <Ionicons
                name={friendsFilter ? 'people' : 'people-outline'}
                size={14}
                color={friendsFilter ? '#007AFF' : '#666'}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.timeChipText, friendsFilter && styles.timeChipTextSelected]}>Friends</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <SectionList
        ref={runsListRef as any}
        sections={runSections}
        keyExtractor={(item) => (item.kind === 'run' ? item.run.id : item.key)}
        renderItem={renderRunItem}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeaderText}>{section.title}</Text>
          </View>
        )}
        stickySectionHeadersEnabled
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          const layoutH = e.nativeEvent.layoutMeasurement.height;
          const contentH = e.nativeEvent.contentSize.height;
          setShowScrollTop(y > 400);
          setShowScrollBottom(contentH - (y + layoutH) > 400);
        }}
        scrollEventThrottle={16}
        ListFooterComponent={runsFooter}
      />

      <ScrollToTopButton
        visible={showScrollTop}
        theme="dark"
        direction="top"
        onPress={() => runsListRef.current?.scrollToOffset({ offset: 0, animated: true })}
        style={{ bottom: 150 }}
      />

      <ScrollToTopButton
        visible={showScrollBottom}
        theme="dark"
        direction="bottom"
        onPress={() => runsListRef.current?.scrollToEnd({ animated: true })}
        style={{ bottom: 90 }}
      />

      {/* Review Modal */}
      {showReviewModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Write a Review</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowReviewModal(false);
                  setReviewComment('');
                  setReviewRating(5);
                }}
              >
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalLabel}>Rating</Text>
            <View style={styles.ratingSelector}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setReviewRating(star)}
                >
                  <Ionicons
                    name={star <= reviewRating ? 'star' : 'star-outline'}
                    size={32}
                    color="#FFD700"
                  />
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.modalLabel}>Comment (optional)</Text>
            <TextInput
              style={styles.reviewInput}
              value={reviewComment}
              onChangeText={setReviewComment}
              placeholder="Share your experience..."
              placeholderTextColor="rgba(255,255,255,0.5)"
              multiline
              numberOfLines={4}
            />

            <TouchableOpacity
              style={styles.submitReviewButton}
              onPress={handleSubmitReview}
              disabled={submittingReview}
            >
              {submittingReview ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitReviewText}>Submit Review</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b1220' },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0b1220',
  },
  topBar: {
    paddingTop: 54,
    paddingBottom: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  backBtn: { padding: 8, width: 40 },
  topTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  stickyFilters: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#0b1220',
  },
  adminBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
  },
  facilityImage: {
    width: '100%',
    height: 240,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  facilityImagePlaceholder: {
    width: '100%',
    height: 240,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  facilityHeader: { padding: 16 },
  name: { color: '#fff', fontSize: 26, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.75)', marginTop: 6, fontSize: 14 },
  filtersContainer: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  dateFiltersContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 8,
  },
  dateChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  dateChipSelected: {
    backgroundColor: '#fff',
    borderColor: '#fff',
  },
  dateChipText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '600',
  },
  dateChipTextSelected: {
    color: '#0b1220',
    fontWeight: '700',
  },
  timeFiltersContainer: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  timeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  timeChipSelected: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  timeChipText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    fontWeight: '600',
  },
  timeChipTextSelected: {
    color: '#fff',
    fontWeight: '700',
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: '#0b1220',
  },
  sectionHeaderText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  sectionEmptyRow: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  sectionEmptyText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    fontWeight: '600',
  },
  runCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  joinButtonContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  joinButton: {
    backgroundColor: '#34C759',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  leaveButton: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  fullButton: {
    backgroundColor: 'rgba(255,149,0,0.3)',
  },
  waitlistButton: {
    backgroundColor: '#FF9500',
  },
  cancelledButton: {
    backgroundColor: 'rgba(255,59,48,0.3)',
  },
  joinButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  runTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  runTopLeft: {
    flex: 1,
    marginRight: 8,
  },
  runTopRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  shareRunButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  runFormatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 6,
  },
  runFormat: { color: '#fff', fontSize: 16, fontWeight: '800' },
  templateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#AF52DE20',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 4,
  },
  templateBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#AF52DE',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  runPlayers: { color: '#34C759', fontSize: 14, fontWeight: '700' },
  runTime: { color: 'rgba(255,255,255,0.75)', marginTop: 6 },
  weatherBadgeRow: {
    marginTop: 8,
    alignItems: 'flex-start',
  },
  countdownContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 4,
  },
  countdownText: {
    color: '#5ac8fa',
    fontSize: 12,
    fontWeight: '600',
  },
  warningContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 4,
    backgroundColor: 'rgba(255,149,0,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  warningText: {
    color: '#FF9500',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: 'rgba(255,255,255,0.75)', fontSize: 16 },
  mapContainer: {
    width: '100%',
    height: 240,
    position: 'relative',
  },
  map: {
    width: '100%',
    height: '100%',
  },
  mapToggle: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mapToggleText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  directionsButton: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  directionsButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  facilityHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  facilityHeaderLeft: {
    flex: 1,
    marginRight: 12,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 4,
  },
  ratingText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  reviewCount: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
  },
  noRatingText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    fontStyle: 'italic',
  },
  favoriteButton: {
    padding: 8,
  },
  amenitiesContainer: {
    marginTop: 16,
  },
  operatingHoursContainer: {
    marginTop: 16,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
  },
  amenitiesList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  amenityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(52, 199, 89, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  amenityText: {
    color: '#34C759',
    fontSize: 12,
    fontWeight: '600',
  },
  hoursRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  hoursDay: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '600',
  },
  hoursTime: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 14,
  },
  reviewsSection: {
    marginTop: 32,
    paddingHorizontal: 16,
  },
  reviewsSectionTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 16,
  },
  reviewCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  reviewAuthor: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  reviewRating: {
    flexDirection: 'row',
    gap: 2,
  },
  reviewComment: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  reviewDate: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewButton: {
    padding: 8,
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modalContent: {
    backgroundColor: '#1a1f2e',
    borderRadius: 20,
    padding: 20,
    width: '90%',
    maxWidth: 400,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
  },
  modalLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 8,
  },
  ratingSelector: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  reviewInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    padding: 12,
    color: '#fff',
    fontSize: 14,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  submitReviewButton: {
    backgroundColor: '#34C759',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  submitReviewText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});

