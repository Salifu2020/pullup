import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Dimensions,
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../../src/contexts/AuthContext';
import { completeOnboarding } from '../../src/services/onboarding';
import { SkillLevel } from '../../src/types';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import { Colors } from '../../src/styles/typography';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ── Data ──────────────────────────────────────────────────────────
const SPORT_OPTIONS = [
  { key: 'basketball', label: 'Basketball', icon: 'basketball-outline', emoji: '⚽' },
  { key: 'soccer', label: 'Soccer', icon: 'football-outline', emoji: '⚽' },
  { key: 'volleyball', label: 'Volleyball', icon: 'tennisball-outline', emoji: '🏐' },
  { key: 'tennis', label: 'Tennis', icon: 'tennisball-outline', emoji: '🎾' },
  { key: 'football', label: 'Football', icon: 'american-football-outline', emoji: '🏈' },
  { key: 'baseball', label: 'Baseball', icon: 'baseball-outline', emoji: '⚾' },
  { key: 'pickleball', label: 'Pickleball', icon: 'tennisball-outline', emoji: '🏓' },
  { key: 'badminton', label: 'Badminton', icon: 'tennisball-outline', emoji: '🏸' },
];

const SKILL_LEVELS: { key: SkillLevel; label: string; description: string; icon: string; color: string }[] = [
  { key: 'beginner', label: 'Beginner', description: 'Just getting started', icon: 'leaf-outline', color: '#4CD964' },
  { key: 'intermediate', label: 'Intermediate', description: 'Know the basics well', icon: 'trending-up-outline', color: '#2DD4BF' },
  { key: 'advanced', label: 'Advanced', description: 'Highly competitive', icon: 'flame-outline', color: '#F59E0B' },
  { key: 'pro', label: 'Pro', description: 'Elite level player', icon: 'trophy-outline', color: '#FFD700' },
];

type OnboardingStep = 'welcome' | 'sports' | 'skill' | 'location' | 'notifications' | 'ready';
const STEPS: OnboardingStep[] = ['welcome', 'sports', 'skill', 'location', 'notifications', 'ready'];

// ── Animated illustration for each step ───────────────────────────
function StepIllustration({ step, isActive }: { step: OnboardingStep; isActive: boolean }) {
  const scaleAnim = useRef(new Animated.Value(0.5)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const bounceAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isActive) {
      scaleAnim.setValue(0.5);
      opacityAnim.setValue(0);
      rotateAnim.setValue(0);
      bounceAnim.setValue(30);
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(bounceAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
      ]).start(() => {
        // Gentle continuous float for the icon
        Animated.loop(
          Animated.sequence([
            Animated.timing(rotateAnim, { toValue: 1, duration: 2500, useNativeDriver: true }),
            Animated.timing(rotateAnim, { toValue: 0, duration: 2500, useNativeDriver: true }),
          ])
        ).start();
      });
    }
  }, [isActive]);

  const floatY = rotateAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });

  const configs: Record<OnboardingStep, { icon: string; size: number; colors: [string, string]; orbitIcons?: string[] }> = {
    welcome: { icon: 'basketball', size: 60, colors: ['rgba(52,199,89,0.2)', 'rgba(52,199,89,0.05)'], orbitIcons: ['people', 'location', 'flash'] },
    sports: { icon: 'basketball', size: 52, colors: ['rgba(255,149,0,0.2)', 'rgba(255,149,0,0.05)'], orbitIcons: ['football', 'tennisball', 'baseball'] },
    skill: { icon: 'trending-up', size: 52, colors: ['rgba(175,82,222,0.2)', 'rgba(175,82,222,0.05)'] },
    location: { icon: 'navigate', size: 52, colors: ['rgba(52,199,89,0.2)', 'rgba(52,199,89,0.05)'], orbitIcons: ['location', 'map'] },
    notifications: { icon: 'notifications', size: 52, colors: ['rgba(255,59,48,0.2)', 'rgba(255,59,48,0.05)'] },
    ready: { icon: 'checkmark-circle', size: 64, colors: ['rgba(52,199,89,0.25)', 'rgba(52,199,89,0.05)'] },
  };

  const cfg = configs[step];

  return (
    <Animated.View style={[styles.illustrationWrap, { opacity: opacityAnim, transform: [{ scale: scaleAnim }, { translateY: Animated.add(bounceAnim, floatY) }] }]}>
      <LinearGradient colors={cfg.colors} style={styles.illustrationCircle}>
        <Ionicons name={cfg.icon as any} size={cfg.size} color="#34C759" />
      </LinearGradient>
      {/* Orbiting mini-icons */}
      {cfg.orbitIcons && cfg.orbitIcons.map((ic, i) => {
        const angle = (i / cfg.orbitIcons!.length) * 2 * Math.PI - Math.PI / 2;
        const radius = 70;
        return (
          <View key={ic} style={[styles.orbitIcon, { top: 60 + Math.sin(angle) * radius - 14, left: 60 + Math.cos(angle) * radius - 14 }]}>
            <Ionicons name={ic as any} size={16} color="rgba(52,199,89,0.6)" />
          </View>
        );
      })}
    </Animated.View>
  );
}

// ── Main Component ────────────────────────────────────────────────
export default function OnboardingScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const flatListRef = useRef<FlatList>(null);

  const [currentStep, setCurrentStep] = useState(0);
  const [selectedSports, setSelectedSports] = useState<Set<string>>(new Set());
  const [skillLevel, setSkillLevel] = useState<SkillLevel | null>(null);
  const [locationGranted, setLocationGranted] = useState(false);
  const [notificationsGranted, setNotificationsGranted] = useState(false);
  const [saving, setSaving] = useState(false);

  // Progress bar animation
  const progressAnim = useRef(new Animated.Value(0)).current;
  // Content fade
  const contentFade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: (currentStep + 1) / STEPS.length,
      duration: 400,
      useNativeDriver: false,
    }).start();
  }, [currentStep]);

  const goToStep = useCallback((index: number) => {
    mediumHaptic();
    // Fade out then in
    Animated.timing(contentFade, { toValue: 0, duration: 120, useNativeDriver: true }).start(() => {
      setCurrentStep(index);
      flatListRef.current?.scrollToIndex({ index, animated: false });
      Animated.timing(contentFade, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    });
  }, []);

  const goNext = useCallback(() => {
    if (currentStep < STEPS.length - 1) goToStep(currentStep + 1);
  }, [currentStep, goToStep]);

  const goBack = useCallback(() => {
    if (currentStep > 0) goToStep(currentStep - 1);
  }, [currentStep, goToStep]);

  const toggleSport = useCallback((sport: string) => {
    mediumHaptic();
    setSelectedSports((prev) => {
      const n = new Set(prev);
      if (n.has(sport)) n.delete(sport); else n.add(sport);
      return n;
    });
  }, []);

  const handleRequestLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setLocationGranted(status === 'granted');
      if (status === 'granted') successHaptic();
      goNext();
    } catch {
      goNext();
    }
  };

  const handleRequestNotifications = async () => {
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      setNotificationsGranted(status === 'granted');
      if (status === 'granted') successHaptic();
      goNext();
    } catch {
      goNext();
    }
  };

  const handleFinish = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await completeOnboarding(user.id, {
        preferredSportTypes: Array.from(selectedSports),
        skillLevel: skillLevel || undefined,
      });
      successHaptic();
      router.replace('/(tabs)');
    } catch (error: any) {
      console.error('Error completing onboarding:', error);
      Alert.alert('Error', 'Failed to save preferences. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await completeOnboarding(user.id, {});
      router.replace('/(tabs)');
    } catch {
      router.replace('/(tabs)');
    } finally {
      setSaving(false);
    }
  };

  // ── Helpers for Next button label ─────────────────
  const getNextLabel = (): string => {
    const step = STEPS[currentStep];
    if (step === 'welcome') return 'Get Started';
    if (step === 'sports') return selectedSports.size > 0 ? 'Continue' : 'Skip';
    if (step === 'skill') return skillLevel ? 'Continue' : 'Skip';
    if (step === 'ready') return 'Find Games';
    return 'Continue';
  };

  const isPermissionStep = STEPS[currentStep] === 'location' || STEPS[currentStep] === 'notifications';

  // ── Render each step ──────────────────────────────
  const renderStep = ({ item, index }: { item: OnboardingStep; index: number }) => {
    const isActive = index === currentStep;

    switch (item) {
      case 'welcome':
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepContent}>
              <StepIllustration step="welcome" isActive={isActive} />
              <Text style={[styles.stepTitle, styles.stepTitleHero]}>Welcome to PullUp</Text>
              <Text style={styles.stepDescription}>
                Find and join pickup games near you.{'\n'}Connect with players, discover facilities,{'\n'}and never miss a run.
              </Text>
              <View style={styles.featureRow}>
                {[
                  { icon: 'search', label: 'Discover' },
                  { icon: 'people', label: 'Connect' },
                  { icon: 'flash', label: 'Play' },
                ].map((f) => (
                  <View key={f.label} style={styles.featurePill}>
                    <Ionicons name={f.icon as any} size={14} color="#34C759" />
                    <Text style={styles.featurePillText}>{f.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        );

      case 'sports':
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>Pick your sports</Text>
              <Text style={styles.stepDescription}>Select the sports you like to play.{'\n'}We'll personalize your feed.</Text>
              <View style={styles.sportGrid}>
                {SPORT_OPTIONS.map((sport) => {
                  const sel = selectedSports.has(sport.key);
                  return (
                    <TouchableOpacity
                      key={sport.key}
                      style={[styles.sportCard, sel && styles.sportCardSelected]}
                      onPress={() => toggleSport(sport.key)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.sportEmoji}>{sport.emoji}</Text>
                      <Text style={[styles.sportCardText, sel && styles.sportCardTextSelected]}>{sport.label}</Text>
                      {sel && (
                        <View style={styles.sportCheck}>
                          <Ionicons name="checkmark" size={12} color="#fff" />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        );

      case 'skill':
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepContent}>
              <StepIllustration step="skill" isActive={isActive} />
              <Text style={styles.stepTitle}>Your skill level</Text>
              <Text style={styles.stepDescription}>This helps us match you with the right games.</Text>
              <View style={styles.skillList}>
                {SKILL_LEVELS.map((level) => {
                  const sel = skillLevel === level.key;
                  return (
                    <TouchableOpacity
                      key={level.key}
                      style={[styles.skillCard, sel && styles.skillCardSelected]}
                      onPress={() => { mediumHaptic(); setSkillLevel(level.key); }}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.skillIconWrap, { backgroundColor: level.color + '20' }]}>
                        <Ionicons name={level.icon as any} size={22} color={level.color} />
                      </View>
                      <View style={styles.skillCardInfo}>
                        <Text style={[styles.skillCardTitle, sel && styles.skillCardTitleSelected]}>{level.label}</Text>
                        <Text style={styles.skillCardDescription}>{level.description}</Text>
                      </View>
                      {sel && <Ionicons name="checkmark-circle" size={22} color="#34C759" />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        );

      case 'location':
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepContent}>
              <StepIllustration step="location" isActive={isActive} />
              <Text style={styles.stepTitle}>Enable Location</Text>
              <Text style={styles.stepDescription}>
                We use your location to show facilities{'\n'}and pickup games near you.
              </Text>
              <View style={styles.permissionBenefits}>
                {[
                  { icon: 'compass-outline', text: 'Find nearby courts & fields' },
                  { icon: 'people-outline', text: 'See who\'s playing around you' },
                  { icon: 'navigate-outline', text: 'Get directions to games' },
                ].map((b) => (
                  <View key={b.text} style={styles.benefitRow}>
                    <Ionicons name={b.icon as any} size={18} color={Colors.accentLink} />
                    <Text style={styles.benefitText}>{b.text}</Text>
                  </View>
                ))}
              </View>
              {locationGranted && (
                <View style={styles.grantedBadge}>
                  <Ionicons name="checkmark-circle" size={18} color="#34C759" />
                  <Text style={styles.grantedText}>Location enabled!</Text>
                </View>
              )}
            </View>
          </View>
        );

      case 'notifications':
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepContent}>
              <StepIllustration step="notifications" isActive={isActive} />
              <Text style={styles.stepTitle}>Stay in the Loop</Text>
              <Text style={styles.stepDescription}>
                Get notified when runs start, spots open up,{'\n'}or friends send you messages.
              </Text>
              <View style={styles.permissionBenefits}>
                {[
                  { icon: 'time-outline', text: 'Run reminders before start time' },
                  { icon: 'flash-outline', text: 'Instant alerts when spots open' },
                  { icon: 'chatbubble-outline', text: 'New message notifications' },
                ].map((b) => (
                  <View key={b.text} style={styles.benefitRow}>
                    <Ionicons name={b.icon as any} size={18} color={Colors.accentLink} />
                    <Text style={styles.benefitText}>{b.text}</Text>
                  </View>
                ))}
              </View>
              {notificationsGranted && (
                <View style={styles.grantedBadge}>
                  <Ionicons name="checkmark-circle" size={18} color="#34C759" />
                  <Text style={styles.grantedText}>Notifications enabled!</Text>
                </View>
              )}
            </View>
          </View>
        );

      case 'ready':
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepContent}>
              <StepIllustration step="ready" isActive={isActive} />
              <Text style={[styles.stepTitle, styles.stepTitleHero]}>You're all set!</Text>
              <Text style={styles.stepDescription}>
                Your next game is just a tap away.
              </Text>
              {/* Summary */}
              <View style={styles.summaryCard}>
                {selectedSports.size > 0 ? (
                  <View style={styles.summaryRow}>
                    <View style={[styles.summaryIconWrap, { backgroundColor: 'rgba(255,149,0,0.15)' }]}>
                      <Ionicons name="basketball" size={16} color={Colors.warning} />
                    </View>
                    <Text style={styles.summaryText} numberOfLines={1}>
                      {Array.from(selectedSports).map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(', ')}
                    </Text>
                  </View>
                ) : null}
                {skillLevel ? (
                  <View style={styles.summaryRow}>
                    <View style={[styles.summaryIconWrap, { backgroundColor: 'rgba(175,82,222,0.15)' }]}>
                      <Ionicons name="trending-up" size={16} color="#AF52DE" />
                    </View>
                    <Text style={styles.summaryText}>{skillLevel.charAt(0).toUpperCase() + skillLevel.slice(1)}</Text>
                  </View>
                ) : null}
                {locationGranted && (
                  <View style={styles.summaryRow}>
                    <View style={[styles.summaryIconWrap, { backgroundColor: 'rgba(52,199,89,0.15)' }]}>
                      <Ionicons name="location" size={16} color="#34C759" />
                    </View>
                    <Text style={styles.summaryText}>Location enabled</Text>
                  </View>
                )}
                {notificationsGranted && (
                  <View style={styles.summaryRow}>
                    <View style={[styles.summaryIconWrap, { backgroundColor: 'rgba(255,59,48,0.15)' }]}>
                      <Ionicons name="notifications" size={16} color="#FF3B30" />
                    </View>
                    <Text style={styles.summaryText}>Notifications enabled</Text>
                  </View>
                )}
                {selectedSports.size === 0 && !skillLevel && !locationGranted && !notificationsGranted && (
                  <Text style={styles.summaryEmptyText}>You can customize these later in Settings</Text>
                )}
              </View>
            </View>
          </View>
        );

      default:
        return null;
    }
  };

  // ── Progress width interpolation ──────────────────
  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['rgba(52,199,89,0.08)', 'transparent', 'rgba(52,199,89,0.04)']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      {/* ── Top Bar ──────────────────────────────── */}
      <View style={styles.topBar}>
        {currentStep > 0 ? (
          <TouchableOpacity style={styles.backButton} onPress={goBack}>
            <Ionicons name="arrow-back" size={20} color="#fff" />
          </TouchableOpacity>
        ) : (
          <View style={styles.backPlaceholder} />
        )}

        {/* Step counter */}
        <Text style={styles.stepCounter}>{currentStep + 1} / {STEPS.length}</Text>

        <TouchableOpacity style={styles.skipButton} onPress={handleSkip} disabled={saving}>
          <Text style={styles.skipButtonText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* ── Progress Bar ─────────────────────────── */}
      <View style={styles.progressBarTrack}>
        <Animated.View style={[styles.progressBarFill, { width: progressWidth }]} />
      </View>

      {/* ── Steps ────────────────────────────────── */}
      <Animated.View style={{ flex: 1, opacity: contentFade }}>
        <FlatList
          ref={flatListRef}
          data={STEPS}
          keyExtractor={(item) => item}
          horizontal
          pagingEnabled
          scrollEnabled={false}
          showsHorizontalScrollIndicator={false}
          renderItem={renderStep}
          getItemLayout={(_, index) => ({
            length: SCREEN_WIDTH,
            offset: SCREEN_WIDTH * index,
            index,
          })}
        />
      </Animated.View>

      {/* ── Bottom Actions ───────────────────────── */}
      <View style={styles.bottomActions}>
        {/* Progress dots */}
        <View style={styles.progressDots}>
          {STEPS.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                index === currentStep && styles.dotActive,
                index < currentStep && styles.dotCompleted,
              ]}
            />
          ))}
        </View>

        {/* Action buttons */}
        {STEPS[currentStep] === 'location' ? (
          <View style={styles.permissionButtons}>
            <TouchableOpacity style={styles.primaryButton} onPress={handleRequestLocation} activeOpacity={0.85}>
              <Ionicons name="navigate" size={20} color="#fff" />
              <Text style={styles.primaryButtonText}>{locationGranted ? 'Continue' : 'Enable Location'}</Text>
            </TouchableOpacity>
            {!locationGranted && (
              <TouchableOpacity style={styles.secondaryButton} onPress={goNext}>
                <Text style={styles.secondaryButtonText}>Maybe Later</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : STEPS[currentStep] === 'notifications' ? (
          <View style={styles.permissionButtons}>
            <TouchableOpacity
              style={[styles.primaryButton, styles.primaryButtonImpact, { backgroundColor: Colors.accentLink }]}
              onPress={handleRequestNotifications}
              activeOpacity={0.85}
            >
              <Ionicons name="notifications" size={20} color="#fff" />
              <Text style={styles.primaryButtonText}>{notificationsGranted ? 'Continue' : 'Enable Notifications'}</Text>
            </TouchableOpacity>
            {!notificationsGranted && (
              <TouchableOpacity style={styles.secondaryButton} onPress={goNext}>
                <Text style={styles.secondaryButtonText}>Maybe Later</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : STEPS[currentStep] === 'ready' ? (
          <TouchableOpacity
            style={[styles.primaryButton, styles.primaryButtonImpact]}
            onPress={handleFinish}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="flash" size={20} color="#fff" />
                <Text style={styles.primaryButtonText}>Find Games</Text>
              </>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.primaryButton, STEPS[currentStep] === 'welcome' && styles.primaryButtonImpact]}
            onPress={goNext}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryButtonText}>{getNextLabel()}</Text>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a1a10' },

  // Top bar
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Platform.OS === 'ios' ? 58 : 44, paddingHorizontal: 20, paddingBottom: 8 },
  backButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  backPlaceholder: { width: 36 },
  stepCounter: { color: 'rgba(255,255,255,0.4)', fontSize: 13, fontWeight: '600' },
  skipButton: { paddingVertical: 6, paddingHorizontal: 12 },
  skipButtonText: { color: 'rgba(255,255,255,0.5)', fontSize: 14, fontWeight: '600' },

  // Progress bar
  progressBarTrack: { height: 3, backgroundColor: 'rgba(255,255,255,0.08)', marginHorizontal: 20, borderRadius: 2, overflow: 'hidden' },
  progressBarFill: { height: '100%', backgroundColor: '#34C759', borderRadius: 2 },

  // Step layout
  stepContainer: { width: SCREEN_WIDTH, flex: 1, paddingHorizontal: 28, paddingTop: 24, paddingBottom: 16 },
  stepContent: { flex: 1, alignItems: 'center' },

  // Illustration
  illustrationWrap: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center', marginBottom: 28, position: 'relative' },
  illustrationCircle: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(52,199,89,0.15)' },
  orbitIcon: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(52,199,89,0.1)', alignItems: 'center', justifyContent: 'center' },

  // Typography
  stepTitle: { fontSize: 26, fontWeight: '800', color: '#fff', textAlign: 'center', marginBottom: 10, letterSpacing: -0.3 },
  stepTitleHero: { fontSize: 28, letterSpacing: -0.9 },
  stepDescription: { fontSize: 15, color: 'rgba(255,255,255,0.5)', textAlign: 'center', lineHeight: 22, marginBottom: 28 },

  // Feature pills (welcome)
  featureRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  featurePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(52,199,89,0.1)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  featurePillText: { color: '#34C759', fontSize: 13, fontWeight: '700' },

  // Sport grid
  sportGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', width: '100%' },
  sportCard: { width: '46%', paddingVertical: 14, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)', alignItems: 'center', gap: 4, position: 'relative' },
  sportCardSelected: { backgroundColor: 'rgba(52,199,89,0.15)', borderColor: '#34C759' },
  sportEmoji: { fontSize: 28 },
  sportCardText: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600' },
  sportCardTextSelected: { color: '#fff', fontWeight: '700' },
  sportCheck: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, backgroundColor: '#34C759', alignItems: 'center', justifyContent: 'center' },

  // Skill list
  skillList: { width: '100%', gap: 10 },
  skillCard: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)', gap: 12 },
  skillCardSelected: { backgroundColor: 'rgba(52,199,89,0.1)', borderColor: '#34C759' },
  skillIconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  skillCardInfo: { flex: 1 },
  skillCardTitle: { color: 'rgba(255,255,255,0.75)', fontSize: 15, fontWeight: '700' },
  skillCardTitleSelected: { color: '#fff' },
  skillCardDescription: { color: 'rgba(255,255,255,0.4)', fontSize: 12, marginTop: 2 },

  // Permission steps
  permissionBenefits: { width: '100%', gap: 14, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 16, padding: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  benefitText: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '600', flex: 1 },
  grantedBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16, backgroundColor: 'rgba(52,199,89,0.12)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  grantedText: { color: '#34C759', fontSize: 13, fontWeight: '700' },

  // Summary (ready step)
  summaryCard: { width: '100%', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 16, gap: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIconWrap: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  summaryText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600', flex: 1 },
  summaryEmptyText: { color: 'rgba(255,255,255,0.35)', fontSize: 13, textAlign: 'center' },

  // Bottom actions
  bottomActions: { paddingHorizontal: 28, paddingBottom: Platform.OS === 'ios' ? 50 : 32, gap: 16 },
  progressDots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)' },
  dotActive: { width: 24, borderRadius: 4, backgroundColor: '#34C759' },
  dotCompleted: { backgroundColor: 'rgba(52,199,89,0.4)' },
  primaryButton: {
    backgroundColor: '#34C759',
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  /** High-impact CTA ring (welcome / ready / teal actions) — isolated to onboarding */
  primaryButtonImpact: {
    borderWidth: 1,
    borderColor: Colors.accentLinkBorder,
    shadowColor: Colors.accentLink,
    shadowOpacity: 0.38,
    shadowRadius: 16,
    elevation: 9,
  },
  primaryButtonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  permissionButtons: { gap: 10 },
  secondaryButton: { alignItems: 'center', paddingVertical: 12 },
  secondaryButtonText: { color: 'rgba(255,255,255,0.5)', fontSize: 15, fontWeight: '600' },
});
