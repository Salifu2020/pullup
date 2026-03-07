import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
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
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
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
import { Colors } from '../../src/styles/typography';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { WeatherBadge } from '../../src/components/WeatherBadge';
import { FillProbabilityBadge } from '../../src/components/FillProbabilityBadge';
import { getOpenCloseStatus } from '../../src/services/facilities';
import { generateFacilityShareContent } from '../../src/services/socialShare';
import { Share } from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GALLERY_HEIGHT = 280;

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

  const handleShareFacility = async () => {
    if (!facility) return;
    try {
      const content = generateFacilityShareContent({
        facilityId: facility.id,
        facilityName: facility.name,
        sportType: facility.sport_type,
        address: facility.address,
        rating: facility.average_rating,
      });
      await Share.share({
        title: content.title,
        message: content.message,
        url: content.url,
      });
      mediumHaptic();
    } catch (error) {
      console.error('Error sharing facility:', error);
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

  // Gallery state
  const [galleryIndex, setGalleryIndex] = useState(0);
  const galleryScrollRef = useRef<ScrollView>(null);

  const gallerySlides = useMemo(() => {
    if (!facility) return [];
    const slides: { type: 'image' | 'map'; uri?: string }[] = [];
    const imageUrls = facility.image_urls?.length
      ? facility.image_urls
      : facility.image_url
        ? [facility.image_url]
        : [];
    imageUrls.forEach((uri) => slides.push({ type: 'image', uri }));
    slides.push({ type: 'map' });
    return slides;
  }, [facility]);

  const onGalleryScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const idx = Math.round(x / SCREEN_WIDTH);
    setGalleryIndex(idx);
  }, []);

  // Star breakdown computation
  const starBreakdown = useMemo(() => {
    const counts = [0, 0, 0, 0, 0]; // index 0 = 1-star, index 4 = 5-star
    reviews.forEach((r) => {
      if (r.rating >= 1 && r.rating <= 5) counts[r.rating - 1]++;
    });
    const total = reviews.length || 1;
    return counts.map((count, i) => ({ stars: i + 1, count, pct: count / total }));
  }, [reviews]);

  const openCloseStatus = useMemo(() => facility ? getOpenCloseStatus(facility) : null, [facility]);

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

    const todayName = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date().getDay()];

    return (
      <View>
        {/* ── Photo Gallery / Carousel ──────────────────── */}
        <View style={styles.galleryContainer}>
          <ScrollView
            ref={galleryScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={onGalleryScroll}
            scrollEventThrottle={16}
          >
            {gallerySlides.map((slide, idx) =>
              slide.type === 'image' ? (
                <View key={`img-${idx}`} style={styles.gallerySlide}>
                  <Image
                    source={{ uri: slide.uri }}
                    style={styles.galleryImage}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={200}
                    placeholder={{ blurhash: 'LGF5]+Yk^6#M@-5c,1J5@[or[Q6.' }}
                  />
                  <LinearGradient
                    colors={['transparent', 'rgba(10,26,16,0.85)']}
                    style={styles.galleryGradient}
                  />
                </View>
              ) : (
                <View key="map-slide" style={styles.gallerySlide}>
                  <MapView
                    style={styles.galleryImage}
                    initialRegion={{
                      latitude: facility.latitude,
                      longitude: facility.longitude,
                      latitudeDelta: 0.008,
                      longitudeDelta: 0.008,
                    }}
                    scrollEnabled={false}
                    zoomEnabled={false}
                    pitchEnabled={false}
                    rotateEnabled={false}
                  >
                    <Marker
                      coordinate={{ latitude: facility.latitude, longitude: facility.longitude }}
                      title={facility.name}
                    />
                  </MapView>
                  <LinearGradient
                    colors={['transparent', 'rgba(10,26,16,0.85)']}
                    style={styles.galleryGradient}
                  />
                  <TouchableOpacity style={styles.galleryDirectionsBtn} onPress={openDirections}>
                    <Ionicons name="navigate" size={16} color="#fff" />
                    <Text style={styles.galleryDirectionsBtnText}>Directions</Text>
                  </TouchableOpacity>
                </View>
              )
            )}
          </ScrollView>

          {/* Page dots */}
          {gallerySlides.length > 1 && (
            <View style={styles.dotsRow}>
              {gallerySlides.map((_, i) => (
                <View key={i} style={[styles.dot, i === galleryIndex && styles.dotActive]} />
              ))}
            </View>
          )}

          {/* Favorite button overlay */}
          {user && (
            <TouchableOpacity style={styles.galleryFavBtn} onPress={handleToggleFavorite}>
              <Ionicons
                name={isFavorited ? 'heart' : 'heart-outline'}
                size={22}
                color={isFavorited ? '#FF3B30' : '#fff'}
              />
            </TouchableOpacity>
          )}

          {/* Slide label (Photo / Map) */}
          <View style={styles.slideLabelContainer}>
            <Ionicons
              name={gallerySlides[galleryIndex]?.type === 'map' ? 'map' : 'image'}
              size={12}
              color="#fff"
            />
            <Text style={styles.slideLabelText}>
              {gallerySlides[galleryIndex]?.type === 'map' ? 'Map' : `${galleryIndex + 1}/${gallerySlides.filter(s => s.type === 'image').length}`}
            </Text>
          </View>
        </View>

        {/* ── Facility Info ─────────────────────────────── */}
        <View style={styles.facilityHeader}>
          <Text style={styles.name}>{facility.name}</Text>

          {/* Rating + Sport badge row */}
          <View style={styles.infoMetaRow}>
            <View style={styles.sportBadge}>
              <Ionicons name="basketball-outline" size={14} color="#34C759" />
              <Text style={styles.sportBadgeText}>{facility.sport_type}</Text>
            </View>
            <View style={styles.ratingContainer}>
              {facility.average_rating && facility.average_rating > 0 ? (
                <>
                  <Ionicons name="star" size={14} color="#FFD700" />
                  <Text style={styles.ratingText}>{facility.average_rating.toFixed(1)}</Text>
                  {facility.total_reviews != null && facility.total_reviews > 0 && (
                    <Text style={styles.reviewCount}>({facility.total_reviews})</Text>
                  )}
                </>
              ) : (
                <Text style={styles.noRatingText}>No ratings yet</Text>
              )}
            </View>
            <View style={styles.runsCountBadge}>
              <Ionicons name="flash-outline" size={14} color="#5ac8fa" />
              <Text style={styles.runsCountText}>{allRuns.length} upcoming</Text>
            </View>
          </View>

          {/* Address */}
          {facility.address && (
            <View style={styles.addressRow}>
              <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.5)" />
              <Text style={styles.addressText}>{facility.address}</Text>
            </View>
          )}

          {/* Open/Close Status */}
          {openCloseStatus && facility.operating_hours && Object.keys(facility.operating_hours).length > 0 && (
            <View style={[styles.openCloseBadge, openCloseStatus.status === 'open' ? styles.openCloseBadgeOpen : styles.openCloseBadgeClosed]}>
              <Ionicons name={openCloseStatus.status === 'open' ? 'checkmark-circle' : 'time-outline'} size={14} color={openCloseStatus.status === 'open' ? '#34C759' : '#8e8e93'} />
              <Text style={[styles.openCloseBadgeText, openCloseStatus.status === 'open' ? styles.openCloseBadgeTextOpen : styles.openCloseBadgeTextClosed]}>{openCloseStatus.label}</Text>
            </View>
          )}

          {/* Get Directions CTA */}
          <TouchableOpacity style={styles.directionsCta} activeOpacity={0.85} onPress={openDirections}>
            <Ionicons name="navigate" size={18} color="#fff" />
            <Text style={styles.directionsCtaText}>Get Directions</Text>
          </TouchableOpacity>

          {/* Description */}
          {facility.description && facility.description.trim().length > 0 && (
            <View style={styles.descriptionContainer}>
              <Text style={styles.descriptionText}>{facility.description}</Text>
            </View>
          )}

          {/* Contact: Phone & Website */}
          {(facility.phone || facility.website) && (
            <View style={styles.contactRow}>
              {facility.phone && (
                <TouchableOpacity
                  style={styles.contactChip}
                  onPress={() => Linking.openURL(`tel:${facility.phone!.replace(/\D/g, '')}`)}
                >
                  <Ionicons name="call-outline" size={14} color="#34C759" />
                  <Text style={styles.contactChipText}>{facility.phone}</Text>
                </TouchableOpacity>
              )}
              {facility.website && (
                <TouchableOpacity
                  style={styles.contactChip}
                  onPress={() => Linking.openURL(facility.website!.startsWith('http') ? facility.website! : `https://${facility.website}`)}
                >
                  <Ionicons name="globe-outline" size={14} color="#34C759" />
                  <Text style={styles.contactChipText} numberOfLines={1}>
                    {facility.website!.replace(/^https?:\/\//, '')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          
          {/* ── Amenities ───────────────────────────────── */}
          {facility.amenities && facility.amenities.length > 0 && (
            <View style={styles.amenitiesContainer}>
              <Text style={styles.sectionTitle}>
                <Ionicons name="checkmark-circle" size={16} color="#34C759" /> Amenities
              </Text>
              <View style={styles.amenitiesList}>
                {facility.amenities.map((amenity, index) => (
                  <View key={index} style={styles.amenityItem}>
                    <Ionicons
                      name={(amenityIcons[amenity.toLowerCase()] || 'checkmark-circle-outline') as any}
                      size={14}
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

          {/* ── Operating Hours ──────────────────────────── */}
          {facility.operating_hours && Object.keys(facility.operating_hours).length > 0 && (
            <View style={styles.operatingHoursContainer}>
              <Text style={styles.sectionTitle}>
                <Ionicons name="time" size={16} color="#5ac8fa" /> Hours
              </Text>
              {days.map((day) => {
                const hours = facility.operating_hours?.[day];
                if (!hours) return null;
                const isToday = day === todayName;
                return (
                  <View key={day} style={[styles.hoursRow, isToday && styles.hoursRowToday]}>
                    <Text style={[styles.hoursDay, isToday && styles.hoursDayToday]}>{dayLabels[day]}</Text>
                    {isToday && <View style={styles.todayDot} />}
                    <Text style={[styles.hoursTime, isToday && styles.hoursTimeToday]}>{hours}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* ── Upcoming Runs Header ──────────────────────── */}
        <View style={styles.runsHeaderRow}>
          <Ionicons name="flash" size={18} color="#34C759" />
          <Text style={styles.runsHeaderTitle}>Upcoming Runs</Text>
          <View style={styles.runsHeaderBadge}>
            <Text style={styles.runsHeaderBadgeText}>{filteredRuns.length}</Text>
          </View>
        </View>
      </View>
    );
  }, [facility, isFavorited, reviews, user, gallerySlides, galleryIndex, allRuns.length, filteredRuns.length, openCloseStatus]);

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

      const priceCents = (item as any).price_cents ?? 500;
      const isCreator = (item as any).created_by === user.id;
      if (priceCents > 0 && !isCreator) {
        router.push({ pathname: '/run-details', params: { runId: item.id, showPayment: '1' } });
        return;
      }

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

        if (waitlistStatus) {
          await leaveWaitlist(item.id, user.id);
          setWaitlistStatus(null);
        }

        onJoinOrLeave();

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
          <FillProbabilityBadge runId={item.id} variant="compact" />
          {((item as any).price_cents ?? 500) > 0 && (
            <View style={styles.feeRow}>
              <Ionicons name="card" size={18} color="#34C759" />
              <Text style={styles.feeRowLabel}>Entry fee</Text>
              <Text style={styles.feeRowAmount}>${(((item as any).price_cents ?? 500) / 100).toFixed(0)}</Text>
            </View>
          )}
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
          {(status === 'upcoming' || status === 'confirmed') && countdown && timeUntil && timeUntil.totalSeconds > 0 && (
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
                    <Text style={styles.joinButtonText}>
                      {((item as any).price_cents ?? 500) > 0 && (item as any).created_by !== user?.id
                        ? `Pay $${(((item as any).price_cents ?? 500) / 100).toFixed(0)} & Join`
                        : 'Join Game'}
                    </Text>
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

  const renderRunItem = ({ item, index, section }: { item: RunListItem; index: number; section: { data: RunListItem[] } }) => {
    if (item.kind === 'empty') {
      return (
        <View style={styles.sectionEmptyRow}>
          <Text style={styles.sectionEmptyText}>{item.message}</Text>
        </View>
      );
    }
    const isLast = index === section.data.length - 1;
    return (
      <View style={styles.timelineRow}>
        {/* Timeline connector */}
        <View style={styles.timelineTrack}>
          <View style={styles.timelineDot} />
          {!isLast && <View style={styles.timelineLine} />}
        </View>
        <View style={styles.timelineCardWrap}>
          <RunCard item={item.run} onJoinOrLeave={fetchRuns} />
        </View>
      </View>
    );
  };

  const runsFooter = () => {
    const avgRating = facility?.average_rating ?? 0;
    const totalReviews = reviews.length;

    return (
      <View style={styles.reviewsSection}>
        {/* ── Section Header ────────────────────── */}
        <View style={styles.reviewsHeaderRow}>
          <Ionicons name="star" size={18} color="#FFD700" />
          <Text style={styles.reviewsSectionTitle}>Reviews</Text>
          {totalReviews > 0 && (
            <View style={styles.reviewsBadge}>
              <Text style={styles.reviewsBadgeText}>{totalReviews}</Text>
            </View>
          )}
        </View>

        {totalReviews > 0 ? (
          <>
            {/* ── Star Breakdown Card ────────────────── */}
            <View style={styles.breakdownCard}>
              <View style={styles.breakdownLeft}>
                <Text style={styles.breakdownBigNum}>{avgRating > 0 ? avgRating.toFixed(1) : '—'}</Text>
                <View style={styles.breakdownStarsRow}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Ionicons
                      key={s}
                      name={s <= Math.round(avgRating) ? 'star' : 'star-outline'}
                      size={14}
                      color="#FFD700"
                    />
                  ))}
                </View>
                <Text style={styles.breakdownTotal}>{totalReviews} review{totalReviews !== 1 ? 's' : ''}</Text>
              </View>
              <View style={styles.breakdownBars}>
                {[...starBreakdown].reverse().map((row) => (
                  <View key={row.stars} style={styles.barRow}>
                    <Text style={styles.barLabel}>{row.stars}</Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${Math.max(row.pct * 100, 2)}%` }]} />
                    </View>
                    <Text style={styles.barCount}>{row.count}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* ── Individual Review Cards ────────────── */}
            {reviews.map((review) => (
              <View key={review.id} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <View style={styles.reviewAuthorRow}>
                    <View style={styles.reviewAvatarCircle}>
                      <Text style={styles.reviewAvatarLetter}>
                        {(review.user?.name || 'A').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View>
                      <Text style={styles.reviewAuthor}>{review.user?.name || 'Anonymous'}</Text>
                      <Text style={styles.reviewDate}>{new Date(review.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
                    </View>
                  </View>
                  <View style={styles.reviewRating}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Ionicons
                        key={star}
                        name={star <= review.rating ? 'star' : 'star-outline'}
                        size={12}
                        color="#FFD700"
                      />
                    ))}
                  </View>
                </View>
                {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
              </View>
            ))}
          </>
        ) : (
          <View style={styles.noReviewsCard}>
            <Ionicons name="chatbubble-outline" size={32} color="rgba(255,255,255,0.2)" />
            <Text style={styles.noReviewsText}>No reviews yet</Text>
            <Text style={styles.noReviewsSub}>Be the first to share your experience!</Text>
            {user && (
              <TouchableOpacity style={styles.writeReviewBtn} onPress={() => setShowReviewModal(true)}>
                <Ionicons name="create-outline" size={16} color="#fff" />
                <Text style={styles.writeReviewBtnText}>Write a Review</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
        <View style={{ height: 40 }} />
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#34C759" />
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
          <TouchableOpacity onPress={handleShareFacility} style={styles.reviewButton}>
            <Ionicons name="share-outline" size={20} color="#fff" />
          </TouchableOpacity>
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
              <Ionicons name="add" size={18} color="#0a1a10" />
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
                color={friendsFilter ? Colors.accent : Colors.textIconMuted}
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
        onScrollToIndexFailed={() => {
          // Fallback: scroll to last section, first item (closer to bottom)
          if (runSections.length > 0) {
            runsListRef.current?.scrollToLocation({
              sectionIndex: runSections.length - 1,
              itemIndex: 0,
              viewPosition: 1,
              animated: true,
            });
          }
        }}
      />

      <ScrollToTopButton
        visible={showScrollTop}
        theme="dark"
        direction="top"
        onPress={() =>
          runsListRef.current?.scrollToLocation({
            sectionIndex: 0,
            itemIndex: 0,
            viewPosition: 0,
            animated: true,
          })
        }
        style={{ bottom: 150 }}
      />

      <ScrollToTopButton
        visible={showScrollBottom}
        theme="dark"
        direction="bottom"
        onPress={() => {
          if (runSections.length === 0) return;
          const lastSection = runSections[runSections.length - 1];
          const lastItemIndex = Math.max(0, lastSection.data.length - 1);
          runsListRef.current?.scrollToLocation({
            sectionIndex: runSections.length - 1,
            itemIndex: lastItemIndex,
            viewPosition: 1,
            viewOffset: -200,
            animated: true,
          });
        }}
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
  container: { flex: 1, backgroundColor: '#0a1a10' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a10' },

  // ── Top bar ────────────────────────────────────
  topBar: { paddingTop: 54, paddingBottom: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  backBtn: { padding: 8, width: 40 },
  topTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reviewButton: { padding: 8 },
  adminBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#34C759', alignItems: 'center', justifyContent: 'center' },

  // ── Gallery / Carousel ─────────────────────────
  galleryContainer: { position: 'relative', width: SCREEN_WIDTH, height: GALLERY_HEIGHT },
  gallerySlide: { width: SCREEN_WIDTH, height: GALLERY_HEIGHT, position: 'relative' },
  galleryImage: { width: '100%', height: '100%', backgroundColor: 'rgba(255,255,255,0.06)' },
  galleryGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 100 },
  galleryDirectionsBtn: { position: 'absolute', bottom: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#34C759', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  galleryDirectionsBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  galleryFavBtn: { position: 'absolute', top: 14, right: 14, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  dotsRow: { position: 'absolute', bottom: 14, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotActive: { width: 20, borderRadius: 3, backgroundColor: '#fff' },
  slideLabelContainer: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  slideLabelText: { color: '#fff', fontSize: 11, fontWeight: '600' },

  // ── Facility Info Header ───────────────────────
  facilityHeader: { padding: 16 },
  name: { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 10 },
  infoMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  sportBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(52,199,89,0.12)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  sportBadgeText: { color: '#34C759', fontSize: 12, fontWeight: '700' },
  ratingContainer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  reviewCount: { color: 'rgba(255,255,255,0.5)', fontSize: 12 },
  noRatingText: { color: 'rgba(255,255,255,0.4)', fontSize: 12, fontStyle: 'italic' },
  runsCountBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(90,200,250,0.12)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  runsCountText: { color: '#5ac8fa', fontSize: 12, fontWeight: '700' },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  addressText: { color: 'rgba(255,255,255,0.55)', fontSize: 13, flex: 1 },
  openCloseBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, marginBottom: 12 },
  openCloseBadgeOpen: { backgroundColor: 'rgba(52,199,89,0.15)' },
  openCloseBadgeClosed: { backgroundColor: 'rgba(142,142,147,0.15)' },
  openCloseBadgeText: { fontSize: 13, fontWeight: '700' },
  openCloseBadgeTextOpen: { color: '#34C759' },
  openCloseBadgeTextClosed: { color: '#8e8e93' },
  directionsCta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#34C759', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16 },
  directionsCtaText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  descriptionContainer: { marginBottom: 16 },
  descriptionText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 22 },
  contactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  contactChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(52,199,89,0.12)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, maxWidth: '100%' },
  contactChipText: { color: '#34C759', fontSize: 13, fontWeight: '600', flex: 1 },

  // ── Amenities ──────────────────────────────────
  amenitiesContainer: { marginBottom: 16 },
  sectionTitle: { color: '#fff', fontSize: 15, fontWeight: '700', marginBottom: 10 },
  amenitiesList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenityItem: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(52,199,89,0.1)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  amenityText: { color: '#34C759', fontSize: 12, fontWeight: '600' },

  // ── Operating Hours ────────────────────────────
  operatingHoursContainer: { marginBottom: 8 },
  hoursRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  hoursRowToday: { backgroundColor: 'rgba(52,199,89,0.06)', marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8 },
  hoursDay: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '600', width: 42 },
  hoursDayToday: { color: '#34C759', fontWeight: '800' },
  todayDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#34C759', marginRight: 'auto', marginLeft: 4 },
  hoursTime: { color: 'rgba(255,255,255,0.5)', fontSize: 13 },
  hoursTimeToday: { color: 'rgba(255,255,255,0.85)', fontWeight: '600' },

  // ── Upcoming Runs Header ───────────────────────
  runsHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  runsHeaderTitle: { color: '#fff', fontSize: 18, fontWeight: '800', flex: 1 },
  runsHeaderBadge: { backgroundColor: 'rgba(52,199,89,0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  runsHeaderBadgeText: { color: '#34C759', fontSize: 12, fontWeight: '700' },

  // ── Sticky Filters ─────────────────────────────
  stickyFilters: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)', backgroundColor: '#0a1a10' },
  dateFiltersContainer: { flexDirection: 'row', gap: 8, paddingVertical: 8 },
  dateChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  dateChipSelected: { backgroundColor: '#fff', borderColor: '#fff' },
  dateChipText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600' },
  dateChipTextSelected: { color: '#0a1a10', fontWeight: '700' },
  timeFiltersContainer: { flexDirection: 'row', gap: 8, marginTop: 8 },
  timeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  timeChipSelected: { backgroundColor: '#34C759', borderColor: '#34C759' },
  timeChipText: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '600' },
  timeChipTextSelected: { color: '#fff', fontWeight: '700' },

  // ── Section Headers ────────────────────────────
  sectionHeader: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10, backgroundColor: '#0a1a10' },
  sectionHeaderText: { color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: '800', letterSpacing: 0.2 },
  sectionEmptyRow: { marginLeft: 40, marginRight: 16, marginBottom: 12, padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  sectionEmptyText: { color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: '600' },

  // ── Timeline ───────────────────────────────────
  timelineRow: { flexDirection: 'row', paddingLeft: 16 },
  timelineTrack: { width: 24, alignItems: 'center', paddingTop: 18 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#34C759', borderWidth: 2, borderColor: 'rgba(52,199,89,0.3)', zIndex: 1 },
  timelineLine: { width: 2, flex: 1, backgroundColor: 'rgba(52,199,89,0.15)', marginTop: -1 },
  timelineCardWrap: { flex: 1 },

  // ── Run Card ───────────────────────────────────
  runCard: { marginRight: 16, marginBottom: 12, padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  joinButtonContainer: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  joinButton: { backgroundColor: '#34C759', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  leaveButton: { backgroundColor: 'rgba(255,255,255,0.12)' },
  fullButton: { backgroundColor: 'rgba(255,149,0,0.3)' },
  waitlistButton: { backgroundColor: '#FF9500' },
  cancelledButton: { backgroundColor: 'rgba(255,59,48,0.3)' },
  joinButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  runTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  runTopLeft: { flex: 1, marginRight: 8 },
  runTopRight: { alignItems: 'flex-end', gap: 8 },
  shareRunButton: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  runFormatRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 },
  runFormat: { color: '#fff', fontSize: 16, fontWeight: '800' },
  templateBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#AF52DE20', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, gap: 4 },
  templateBadgeText: { fontSize: 10, fontWeight: '700', color: '#AF52DE' },
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(52,199,89,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.35)',
  },
  feeRowLabel: { fontSize: 14, color: 'rgba(255,255,255,0.9)', fontWeight: '600' },
  feeRowAmount: { fontSize: 20, fontWeight: '800', color: '#34C759', marginLeft: 'auto' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, gap: 4 },
  statusText: { fontSize: 11, fontWeight: '700' },
  runPlayers: { color: '#34C759', fontSize: 14, fontWeight: '700' },
  runTime: { color: 'rgba(255,255,255,0.75)', marginTop: 6 },
  weatherBadgeRow: { marginTop: 8, alignItems: 'flex-start' },
  countdownContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4 },
  countdownText: { color: '#5ac8fa', fontSize: 12, fontWeight: '600' },
  warningContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4, backgroundColor: 'rgba(255,149,0,0.15)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' },
  warningText: { color: '#FF9500', fontSize: 12, fontWeight: '700' },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: 'rgba(255,255,255,0.75)', fontSize: 16 },

  // ── Reviews Section ────────────────────────────
  reviewsSection: { marginTop: 24, paddingHorizontal: 16 },
  reviewsHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  reviewsSectionTitle: { color: '#fff', fontSize: 18, fontWeight: '800', flex: 1 },
  reviewsBadge: { backgroundColor: 'rgba(255,215,0,0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  reviewsBadgeText: { color: '#FFD700', fontSize: 12, fontWeight: '700' },

  // Star Breakdown
  breakdownCard: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  breakdownLeft: { alignItems: 'center', justifyContent: 'center', marginRight: 20, width: 70 },
  breakdownBigNum: { color: '#fff', fontSize: 36, fontWeight: '800', lineHeight: 40 },
  breakdownStarsRow: { flexDirection: 'row', gap: 2, marginTop: 4 },
  breakdownTotal: { color: 'rgba(255,255,255,0.4)', fontSize: 11, marginTop: 4, fontWeight: '600' },
  breakdownBars: { flex: 1, justifyContent: 'center', gap: 5 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  barLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 11, fontWeight: '700', width: 10, textAlign: 'right' },
  barTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: '#FFD700' },
  barCount: { color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: '600', width: 18 },

  // Review Cards
  reviewCard: { backgroundColor: 'rgba(255,255,255,0.06)', padding: 14, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  reviewAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  reviewAvatarCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(52,199,89,0.15)', alignItems: 'center', justifyContent: 'center' },
  reviewAvatarLetter: { color: '#34C759', fontSize: 14, fontWeight: '700' },
  reviewAuthor: { color: '#fff', fontSize: 13, fontWeight: '700' },
  reviewRating: { flexDirection: 'row', gap: 1 },
  reviewComment: { color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 19, marginTop: 2 },
  reviewDate: { color: 'rgba(255,255,255,0.35)', fontSize: 11, marginTop: 2 },

  // No Reviews
  noReviewsCard: { alignItems: 'center', paddingVertical: 32 },
  noReviewsText: { color: 'rgba(255,255,255,0.5)', fontSize: 16, fontWeight: '700', marginTop: 12 },
  noReviewsSub: { color: 'rgba(255,255,255,0.3)', fontSize: 13, marginTop: 4 },
  writeReviewBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16, backgroundColor: '#34C759', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
  writeReviewBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // ── Review Modal ───────────────────────────────
  modalOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', zIndex: 1000 },
  modalContent: { backgroundColor: '#0f2518', borderRadius: 20, padding: 20, width: '90%', maxWidth: 400, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  modalLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  ratingSelector: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 8 },
  reviewInput: { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', borderRadius: 12, padding: 12, color: '#fff', fontSize: 14, minHeight: 100, textAlignVertical: 'top' },
  submitReviewButton: { backgroundColor: '#34C759', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  submitReviewText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});

