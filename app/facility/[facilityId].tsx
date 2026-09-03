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
import { FacilityReview } from '../../src/types';
import { getFriends } from '../../src/services/userConnections';
import {
  generateDateFilters,
  filterRunsByDateTime,
  isSameDay,
  type TimeFilterOption,
  getTimeFilterLabel,
} from '../../src/utils/dateFilters';
import { Colors } from '../../src/styles/typography';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { getOpenCloseStatus } from '../../src/services/facilities';
import { generateFacilityShareContent } from '../../src/services/socialShare';
import { Share } from 'react-native';
import { FacilityRunCard } from '../../src/components/FacilityRunCard';
import { ChatPitchBackground, CHAT_PITCH_BASE } from '../../src/components/ChatPitchBackground';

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
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const [reviewsExpanded, setReviewsExpanded] = useState(false);

  useEffect(() => {
    if (!facilityId) return;
    fetchAll();
    checkAdmin();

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

  // Refresh user-scoped data after late login / account switch
  useEffect(() => {
    if (!facilityId) return;
    if (user) {
      fetchFavoriteStatus();
      fetchFriends();
      fetchReviews();
    } else {
      setIsFavorited(false);
      setFriends([]);
      setUserReview(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, facilityId]);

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
      Alert.alert('Sign in to stay in the loop', 'We’ll ping you when someone hosts a run here.');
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

  const openHostRun = () => {
    if (!facilityId) return;
    mediumHaptic();
    router.push({ pathname: '/create-run', params: { facilityId } });
  };

  const openReviewModal = () => {
    if (userReview) {
      setReviewRating(userReview.rating);
      setReviewComment(userReview.comment || '');
    } else {
      setReviewRating(5);
      setReviewComment('');
    }
    setShowReviewModal(true);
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

    return (
      <View>
        {/* ── Photo Gallery ─────────────────────────────── */}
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
                </View>
              )
            )}
          </ScrollView>

          {gallerySlides.length > 1 && (
            <View style={styles.dotsRow}>
              {gallerySlides.map((_, i) => (
                <View key={i} style={[styles.dot, i === galleryIndex && styles.dotActive]} />
              ))}
            </View>
          )}

          <View style={styles.slideLabelContainer}>
            <Ionicons
              name={gallerySlides[galleryIndex]?.type === 'map' ? 'map' : 'image'}
              size={12}
              color="#fff"
            />
            <Text style={styles.slideLabelText}>
              {gallerySlides[galleryIndex]?.type === 'map'
                ? 'Map'
                : `${galleryIndex + 1}/${gallerySlides.filter((s) => s.type === 'image').length}`}
            </Text>
          </View>
        </View>

        {/* ── Identity ──────────────────────────────────── */}
        <View style={styles.facilityHeader}>
          <Text style={styles.name}>{facility.name}</Text>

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
            {openCloseStatus &&
              facility.operating_hours &&
              Object.keys(facility.operating_hours).length > 0 && (
                <View
                  style={[
                    styles.openCloseBadge,
                    openCloseStatus.status === 'open'
                      ? styles.openCloseBadgeOpen
                      : styles.openCloseBadgeClosed,
                  ]}
                >
                  <Ionicons
                    name={openCloseStatus.status === 'open' ? 'checkmark-circle' : 'time-outline'}
                    size={14}
                    color={openCloseStatus.status === 'open' ? '#34C759' : '#8e8e93'}
                  />
                  <Text
                    style={[
                      styles.openCloseBadgeText,
                      openCloseStatus.status === 'open'
                        ? styles.openCloseBadgeTextOpen
                        : styles.openCloseBadgeTextClosed,
                    ]}
                  >
                    {openCloseStatus.label}
                  </Text>
                </View>
              )}
          </View>

          {facility.address ? (
            <View style={styles.addressRow}>
              <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.5)" />
              <Text style={styles.addressText}>{facility.address}</Text>
            </View>
          ) : null}

          {/* ── Actions ─────────────────────────────────── */}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.actionPrimary} activeOpacity={0.85} onPress={openDirections}>
              <Ionicons name="navigate" size={16} color="#fff" />
              <Text style={styles.actionPrimaryText}>Directions</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionSecondary, isFavorited && styles.actionSecondaryActive]}
              onPress={handleToggleFavorite}
              accessibilityLabel={isFavorited ? 'Remove favorite' : 'Add favorite'}
            >
              <Ionicons
                name={isFavorited ? 'heart' : 'heart-outline'}
                size={18}
                color={isFavorited ? '#FF3B30' : '#fff'}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionSecondary}
              onPress={handleShareFacility}
              accessibilityLabel="Share facility"
            >
              <Ionicons name="share-outline" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Upcoming Runs ─────────────────────────────── */}
        <View style={styles.runsHeaderRow}>
          <Ionicons name="flash" size={18} color="#34C759" />
          <Text style={styles.runsHeaderTitle}>Upcoming Runs</Text>
          <View style={styles.runsHeaderBadge}>
            <Text style={styles.runsHeaderBadgeText}>{filteredRuns.length}</Text>
          </View>
        </View>
      </View>
    );
  }, [
    facility,
    isFavorited,
    user,
    gallerySlides,
    galleryIndex,
    filteredRuns.length,
    openCloseStatus,
  ]);

  type RunListItem =
    | { kind: 'run'; run: Run }
    | { kind: 'empty'; key: string; message: string; discovery?: boolean };

  const runSections = useMemo(() => {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const endOfWeek = new Date(now);
    endOfWeek.setDate(now.getDate() + 7);

    const makeEmpty = (key: string, message: string, discovery = false): RunListItem => ({
      kind: 'empty',
      key,
      message,
      discovery,
    });
    const wrap = (run: Run): RunListItem => ({ kind: 'run', run });

    // If user selected a specific day, show a single section for that day.
    if (selectedDate) {
      const title = selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
      const data =
        filteredRuns.length > 0
          ? filteredRuns.map(wrap)
          : [makeEmpty('empty-selected', 'Nobody’s on the schedule. Be the one who pulls up first.', true)];
      return [{ title, data }];
    }

    // Thin / empty supply: one clear CTA instead of three dead-end rows
    if (filteredRuns.length === 0) {
      const message =
        allRuns.length === 0
          ? 'Quiet court. Host a run, or tap Notify me so you don’t miss the next one.'
          : 'Nothing matches. Host one anyway, or clear filters and see what’s live.';
      return [
        {
          title: 'Pull up',
          data: [makeEmpty('empty-discovery', message, true)],
        },
      ];
    }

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
  }, [filteredRuns, selectedDate, allRuns.length]);

  const primaryRun = filteredRuns[0] || null;
  const primaryRunTimeLabel = primaryRun
    ? new Date(primaryRun.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : null;

  const renderRunItem = ({ item, index, section }: { item: RunListItem; index: number; section: { data: RunListItem[] } }) => {
    if (item.kind === 'empty') {
      if (item.discovery) {
        return (
          <View style={styles.discoveryEmptyCard}>
            <Text style={styles.discoveryEmptyTitle}>Be the first to pull up</Text>
            <Text style={styles.discoveryEmptyText}>{item.message}</Text>
            <TouchableOpacity style={styles.discoveryPrimaryBtn} onPress={openHostRun} activeOpacity={0.85}>
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.discoveryPrimaryBtnText}>Host a run</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.discoveryNotifyBtn}
              onPress={handleToggleFavorite}
              activeOpacity={0.7}
              accessibilityLabel={isFavorited ? 'Stop notifications' : 'Get notified about new runs'}
            >
              <Ionicons
                name={isFavorited ? 'notifications' : 'notifications-outline'}
                size={15}
                color={isFavorited ? '#34C759' : 'rgba(255,255,255,0.65)'}
              />
              <Text style={[styles.discoveryNotifyText, isFavorited && styles.discoveryNotifyTextActive]}>
                {isFavorited ? 'You’re locked in' : 'Notify me'}
              </Text>
            </TouchableOpacity>
          </View>
        );
      }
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
          <FacilityRunCard item={item.run} facility={facility} onJoinOrLeave={fetchRuns} />
        </View>
      </View>
    );
  };

  const runsFooter = () => {
    const avgRating = facility?.average_rating ?? 0;
    const totalReviews = reviews.length;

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
    const todayName = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
      new Date().getDay()
    ];

    const hasAbout =
      !!facility &&
      (!!facility.description?.trim() ||
        !!facility.phone ||
        !!facility.website ||
        (facility.amenities && facility.amenities.length > 0) ||
        (facility.operating_hours && Object.keys(facility.operating_hours).length > 0));

    return (
      <View style={styles.footerWrap}>
        {hasAbout ? (
          <View style={styles.aboutSection}>
            <TouchableOpacity
              style={styles.aboutToggle}
              onPress={() => {
                mediumHaptic();
                setAboutExpanded((v) => !v);
              }}
              activeOpacity={0.85}
            >
              <View style={styles.aboutToggleLeft}>
                <Ionicons name="information-circle-outline" size={18} color="#34C759" />
                <Text style={styles.aboutToggleTitle}>About this place</Text>
              </View>
              <Ionicons
                name={aboutExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="rgba(255,255,255,0.5)"
              />
            </TouchableOpacity>

            {aboutExpanded && facility ? (
              <View style={styles.aboutBody}>
                {facility.description && facility.description.trim().length > 0 ? (
                  <Text style={styles.descriptionText}>{facility.description}</Text>
                ) : null}

                {(facility.phone || facility.website) && (
                  <View style={styles.contactRow}>
                    {facility.phone ? (
                      <TouchableOpacity
                        style={styles.contactChip}
                        onPress={() => Linking.openURL(`tel:${facility.phone!.replace(/\D/g, '')}`)}
                      >
                        <Ionicons name="call-outline" size={14} color="#34C759" />
                        <Text style={styles.contactChipText}>{facility.phone}</Text>
                      </TouchableOpacity>
                    ) : null}
                    {facility.website ? (
                      <TouchableOpacity
                        style={styles.contactChip}
                        onPress={() =>
                          Linking.openURL(
                            facility.website!.startsWith('http')
                              ? facility.website!
                              : `https://${facility.website}`
                          )
                        }
                      >
                        <Ionicons name="globe-outline" size={14} color="#34C759" />
                        <Text style={styles.contactChipText} numberOfLines={1}>
                          {facility.website!.replace(/^https?:\/\//, '')}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                )}

                {facility.amenities && facility.amenities.length > 0 ? (
                  <View style={styles.amenitiesContainer}>
                    <Text style={styles.sectionTitle}>Amenities</Text>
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
                ) : null}

                {facility.operating_hours && Object.keys(facility.operating_hours).length > 0 ? (
                  <View style={styles.operatingHoursContainer}>
                    <Text style={styles.sectionTitle}>Hours</Text>
                    {days.map((day) => {
                      const hours = facility.operating_hours?.[day];
                      if (!hours) return null;
                      const isToday = day === todayName;
                      return (
                        <View key={day} style={[styles.hoursRow, isToday && styles.hoursRowToday]}>
                          <Text style={[styles.hoursDay, isToday && styles.hoursDayToday]}>
                            {dayLabels[day]}
                          </Text>
                          {isToday ? <View style={styles.todayDot} /> : null}
                          <Text style={[styles.hoursTime, isToday && styles.hoursTimeToday]}>
                            {hours}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.reviewsFold}>
          <TouchableOpacity
            style={styles.aboutToggle}
            onPress={() => {
              mediumHaptic();
              setReviewsExpanded((v) => !v);
            }}
            activeOpacity={0.85}
          >
            <View style={styles.aboutToggleLeft}>
              <Ionicons name="star-outline" size={18} color="#FFD700" />
              <Text style={styles.aboutToggleTitle}>Reviews</Text>
            </View>
            <View style={styles.reviewsToggleMeta}>
              {totalReviews > 0 ? (
                <Text style={styles.reviewsToggleHint}>
                  {avgRating > 0 ? avgRating.toFixed(1) : '—'} · {totalReviews}
                </Text>
              ) : (
                <Text style={styles.reviewsToggleHint}>None yet</Text>
              )}
              <Ionicons
                name={reviewsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="rgba(255,255,255,0.5)"
              />
            </View>
          </TouchableOpacity>

          {reviewsExpanded ? (
            <View style={styles.aboutBody}>
          {totalReviews > 0 ? (
            <>
              <View style={styles.breakdownCard}>
                <View style={styles.breakdownLeft}>
                  <Text style={styles.breakdownBigNum}>
                    {avgRating > 0 ? avgRating.toFixed(1) : '—'}
                  </Text>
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
                  <Text style={styles.breakdownTotal}>
                    {totalReviews} review{totalReviews !== 1 ? 's' : ''}
                  </Text>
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
                        <Text style={styles.reviewDate}>
                          {new Date(review.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </Text>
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
                <TouchableOpacity
                  style={styles.writeReviewBtn}
                  onPress={openReviewModal}
                >
                  <Ionicons name="create-outline" size={16} color="#fff" />
                  <Text style={styles.writeReviewBtnText}>Write a Review</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
            </View>
          ) : null}
        </View>
        <View style={{ height: 120 }} />
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ChatPitchBackground />
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ChatPitchBackground />
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Facility</Text>
        <View style={styles.topBarRight}>
          {user && (
            <TouchableOpacity
              onPress={openReviewModal}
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
              accessibilityLabel="Add run as admin"
            >
              <Ionicons name="add" size={18} color="#0a1a10" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={openHostRun}
              style={styles.adminBtn}
              accessibilityLabel="Host a run"
            >
              <Ionicons name="add" size={18} color="#0a1a10" />
            </TouchableOpacity>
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
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} />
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
        style={{ bottom: 100 }}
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
        style={{ bottom: 160 }}
      />

      {/* Sticky action rail */}
      <View style={styles.actionRail}>
        <TouchableOpacity
          style={styles.railButton}
          onPress={() => {
            if (primaryRun) {
              router.push({ pathname: '/run-details', params: { runId: primaryRun.id } });
            } else {
              openHostRun();
            }
          }}
          activeOpacity={0.85}
        >
          <Ionicons name={primaryRun ? 'flash' : 'add'} size={16} color="#fff" />
          <Text style={styles.railButtonText}>
            {primaryRun
              ? `Pull up · ${primaryRun.format}${primaryRunTimeLabel ? ` · ${primaryRunTimeLabel}` : ''}`
              : 'Host the first run'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Review Modal */}
      {showReviewModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{userReview ? 'Edit Your Review' : 'Write a Review'}</Text>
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
  container: { flex: 1, backgroundColor: CHAT_PITCH_BASE },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: CHAT_PITCH_BASE },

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
  dotsRow: { position: 'absolute', bottom: 14, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotActive: { width: 20, borderRadius: 3, backgroundColor: '#fff' },
  slideLabelContainer: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  slideLabelText: { color: '#fff', fontSize: 11, fontWeight: '600' },

  // ── Facility Info Header ───────────────────────
  facilityHeader: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  name: { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 10 },
  infoMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  sportBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(52,199,89,0.12)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  sportBadgeText: { color: '#34C759', fontSize: 12, fontWeight: '700' },
  ratingContainer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  reviewCount: { color: 'rgba(255,255,255,0.5)', fontSize: 12 },
  noRatingText: { color: 'rgba(255,255,255,0.4)', fontSize: 12, fontStyle: 'italic' },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  addressText: { color: 'rgba(255,255,255,0.55)', fontSize: 13, flex: 1 },
  openCloseBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  openCloseBadgeOpen: { backgroundColor: 'rgba(52,199,89,0.15)' },
  openCloseBadgeClosed: { backgroundColor: 'rgba(142,142,147,0.15)' },
  openCloseBadgeText: { fontSize: 12, fontWeight: '700' },
  openCloseBadgeTextOpen: { color: '#34C759' },
  openCloseBadgeTextClosed: { color: '#8e8e93' },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  actionPrimary: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#34C759',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionPrimaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  actionSecondary: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSecondaryActive: {
    borderColor: 'rgba(255,59,48,0.35)',
    backgroundColor: 'rgba(255,59,48,0.12)',
  },
  descriptionText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 22, marginBottom: 12 },
  contactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  contactChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(52,199,89,0.12)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, maxWidth: '100%' },
  contactChipText: { color: '#34C759', fontSize: 13, fontWeight: '600', flexShrink: 1 },

  // ── Amenities ──────────────────────────────────
  amenitiesContainer: {
    marginBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 14,
    padding: 12,
  },
  sectionTitle: { color: '#fff', fontSize: 14, fontWeight: '700', marginBottom: 10 },
  amenitiesList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenityItem: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(52,199,89,0.1)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  amenityText: { color: '#34C759', fontSize: 12, fontWeight: '600' },

  // ── Operating Hours ────────────────────────────
  operatingHoursContainer: {
    marginBottom: 4,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 14,
    padding: 12,
  },
  hoursRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  hoursRowToday: { backgroundColor: 'rgba(52,199,89,0.06)', marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8 },
  hoursDay: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '600', width: 42 },
  hoursDayToday: { color: '#34C759', fontWeight: '800' },
  todayDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#34C759', marginRight: 'auto', marginLeft: 4 },
  hoursTime: { color: 'rgba(255,255,255,0.5)', fontSize: 13 },
  hoursTimeToday: { color: 'rgba(255,255,255,0.85)', fontWeight: '600' },

  // ── About ──────────────────────────────────────
  footerWrap: { marginTop: 8 },
  aboutSection: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 16,
    overflow: 'hidden',
  },
  reviewsFold: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 8,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 16,
    overflow: 'hidden',
  },
  reviewsToggleMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reviewsToggleHint: { color: 'rgba(255,255,255,0.45)', fontSize: 13, fontWeight: '600' },
  aboutToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  aboutToggleLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aboutToggleTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  aboutBody: { paddingHorizontal: 14, paddingBottom: 14, borderTopWidth: 1, borderTopColor: Colors.surfaceCardBorder },

  // ── Upcoming Runs Header ───────────────────────
  runsHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  runsHeaderTitle: { color: '#fff', fontSize: 18, fontWeight: '800', flex: 1 },
  runsHeaderBadge: { backgroundColor: 'rgba(52,199,89,0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  runsHeaderBadgeText: { color: '#34C759', fontSize: 12, fontWeight: '700' },

  // ── Sticky Filters ─────────────────────────────
  stickyFilters: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Colors.surfaceCardBorder, backgroundColor: Colors.surfaceCard },
  dateFiltersContainer: { flexDirection: 'row', gap: 8, paddingVertical: 8 },
  dateChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  dateChipSelected: { backgroundColor: '#fff', borderColor: '#fff' },
  dateChipText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600' },
  dateChipTextSelected: { color: '#0a1a10', fontWeight: '700' },
  timeFiltersContainer: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  timeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  timeChipSelected: { backgroundColor: '#34C759', borderColor: '#34C759' },
  timeChipText: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '600' },
  timeChipTextSelected: { color: '#fff', fontWeight: '700' },

  // ── Section Headers ────────────────────────────
  sectionHeader: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10, backgroundColor: 'transparent' },
  sectionHeaderText: { color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: '800', letterSpacing: 0.2 },
  sectionEmptyRow: { marginLeft: 40, marginRight: 16, marginBottom: 12, padding: 14, borderRadius: 14, backgroundColor: Colors.surfaceCard, borderWidth: 1, borderColor: Colors.surfaceCardBorder },
  sectionEmptyText: { color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: '600' },
  discoveryEmptyCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 22,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
  },
  discoveryEmptyTitle: { color: '#fff', fontSize: 17, fontWeight: '800', marginBottom: 6, letterSpacing: -0.2 },
  discoveryEmptyText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
    maxWidth: 280,
  },
  discoveryPrimaryBtn: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#34C759',
    paddingVertical: 13,
    borderRadius: 12,
  },
  discoveryPrimaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  discoveryNotifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
    paddingVertical: 4,
  },
  discoveryNotifyText: { color: 'rgba(255,255,255,0.55)', fontSize: 13, fontWeight: '600' },
  discoveryNotifyTextActive: { color: '#34C759' },

  // ── Timeline ───────────────────────────────────
  timelineRow: { flexDirection: 'row', paddingLeft: 16 },
  timelineTrack: { width: 24, alignItems: 'center', paddingTop: 18 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#34C759', borderWidth: 2, borderColor: 'rgba(52,199,89,0.3)', zIndex: 1 },
  timelineLine: { width: 2, flex: 1, backgroundColor: 'rgba(52,199,89,0.15)', marginTop: -1 },
  timelineCardWrap: { flex: 1 },

  // ── Reviews Section ────────────────────────────
  reviewsSection: { marginTop: 16, paddingHorizontal: 16 },
  reviewsHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  reviewsSectionTitle: { color: '#fff', fontSize: 18, fontWeight: '800', flex: 1 },
  reviewsBadge: { backgroundColor: 'rgba(255,215,0,0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  reviewsBadgeText: { color: '#FFD700', fontSize: 12, fontWeight: '700' },

  // Star Breakdown
  breakdownCard: { flexDirection: 'row', backgroundColor: Colors.surfaceCard, borderRadius: 14, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: Colors.surfaceCardBorder },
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
  reviewCard: { backgroundColor: Colors.surfaceCard, padding: 14, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: Colors.surfaceCardBorder },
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
  modalContent: { backgroundColor: Colors.surfaceCard, borderRadius: 20, padding: 20, width: '90%', maxWidth: 400, borderWidth: 1, borderColor: Colors.surfaceCardBorder },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  modalLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  ratingSelector: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 8 },
  reviewInput: { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', borderRadius: 12, padding: 12, color: '#fff', fontSize: 14, minHeight: 100, textAlignVertical: 'top' },
  submitReviewButton: { backgroundColor: '#34C759', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  submitReviewText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  actionRail: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(10,26,16,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.18)',
    borderRadius: 16,
    padding: 10,
  },
  railButton: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#34C759',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  railButtonDisabled: {
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  railButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
});

