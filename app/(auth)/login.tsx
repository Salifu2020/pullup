import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  Dimensions,
  Keyboard,
  TouchableWithoutFeedback,
  Alert,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/services/supabase';
import { hasCompletedOnboarding } from '../../src/services/onboarding';
import { lightHaptic, successHaptic, errorHaptic } from '../../src/utils/haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BackgroundParticles from '../../src/components/BackgroundParticles';
import { signInWithGoogle, signInWithApple, isAppleSignInAvailable } from '../../src/services/oauthLogin';
import { isRateLimited, getResetTime } from '../../src/services/rateLimit';
import { authAudit } from '../../src/services/securityAudit';
import {
  isBiometricAvailable,
  isBiometricLoginEnabled,
  getBiometricLabel,
  getBiometricIcon,
  authenticateWithBiometrics,
  getBiometricCredentials,
  saveBiometricCredentials,
} from '../../src/services/biometricAuth';

const LAST_EMAIL_KEY = '@pullup_last_email';

const { width } = Dimensions.get('window');

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ email?: string; password?: string; general?: string }>({});
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({});
  const [isReturningUser, setIsReturningUser] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Biometrics');
  const [biometricIconName, setBiometricIconName] = useState('finger-print-outline');
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'apple' | null>(null);
  const [throttleSeconds, setThrottleSeconds] = useState(0);
  const throttleTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const { signIn } = useAuth();
  const router = useRouter();

  // Input refs for keyboard chaining
  const passwordRef = useRef<TextInput>(null);

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Load last logged-in email and check biometric availability
  useEffect(() => {
    AsyncStorage.getItem(LAST_EMAIL_KEY).then((savedEmail) => {
      if (savedEmail) {
        setEmail(savedEmail);
        setIsReturningUser(true);
      }
    }).catch(() => {});

    // Check if biometric login is available and enabled
    (async () => {
      const available = await isBiometricAvailable();
      const enabled = await isBiometricLoginEnabled();
      if (available && enabled) {
        setBiometricAvailable(true);
        const label = await getBiometricLabel();
        const icon = await getBiometricIcon();
        setBiometricLabel(label);
        setBiometricIconName(icon);
      }
    })();

    // Check Apple Sign-In availability
    isAppleSignInAvailable().then(setAppleAvailable);

    return () => {
      if (throttleTimer.current) clearInterval(throttleTimer.current);
    };
  }, []);

  // Auto-focus password field for returning users
  useEffect(() => {
    if (isReturningUser) {
      // Small delay to let the entrance animation settle
      const timer = setTimeout(() => {
        passwordRef.current?.focus();
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [isReturningUser]);

  // Validate on change
  const validateEmail = (value: string) => {
    if (!value) return 'Email is required';
    if (!EMAIL_REGEX.test(value)) return 'Enter a valid email address';
    return undefined;
  };

  const validatePassword = (value: string) => {
    if (!value) return 'Password is required';
    return undefined;
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (touched.email) {
      setErrors(prev => ({ ...prev, email: validateEmail(value), general: undefined }));
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (touched.password) {
      setErrors(prev => ({ ...prev, password: validatePassword(value), general: undefined }));
    }
  };

  const handleBlur = (field: 'email' | 'password') => {
    setFocusedField(null);
    setTouched(prev => ({ ...prev, [field]: true }));
    if (field === 'email') {
      setErrors(prev => ({ ...prev, email: validateEmail(email) }));
    } else {
      setErrors(prev => ({ ...prev, password: validatePassword(password) }));
    }
  };

  // Animated values
  const logoAnim = useRef(new Animated.Value(0)).current;
  const titleAnim = useRef(new Animated.Value(0)).current;
  const subtitleAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(0)).current;
  const buttonAnim = useRef(new Animated.Value(0)).current;
  const footerAnim = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const successOverlayAnim = useRef(new Animated.Value(0)).current;
  const successIconScale = useRef(new Animated.Value(0.5)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;

  const triggerShake = () => {
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 4, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    Animated.stagger(120, [
      Animated.spring(logoAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(titleAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(subtitleAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(formAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(buttonAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(footerAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
    ]).start();
  }, []);

  // Pulsing glow on button when form is ready
  const formReady = email.length > 0 && password.length > 0 && !loading && throttleSeconds === 0;

  useEffect(() => {
    if (formReady) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, { toValue: 1, duration: 1200, useNativeDriver: false }),
          Animated.timing(glowAnim, { toValue: 0, duration: 1200, useNativeDriver: false }),
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      glowAnim.setValue(0);
    }
  }, [formReady]);

  const glowShadowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.2, 0.7],
  });

  const glowShadowRadius = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 24],
  });

  const animStyle = (anim: Animated.Value, offsetY = 30) => ({
    opacity: anim,
    transform: [
      { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [offsetY, 0] }) },
    ],
  });

  const handlePressIn = () => {
    lightHaptic();
    Animated.spring(buttonScale, { toValue: 0.96, useNativeDriver: true, tension: 200, friction: 10 }).start();
  };
  const handlePressOut = () => {
    Animated.spring(buttonScale, { toValue: 1, useNativeDriver: true, tension: 200, friction: 10 }).start();
  };

  const playSuccessTransition = (destination: string) => {
    return new Promise<void>((resolve) => {
      Animated.parallel([
        Animated.timing(successOverlayAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.spring(successIconScale, {
          toValue: 1,
          tension: 50,
          friction: 6,
          useNativeDriver: true,
        }),
      ]).start(() => {
        router.replace(destination as any);
        resolve();
      });
    });
  };

  const navigateAfterLogin = async () => {
    const { data: { user: authUser } } = await supabase.auth.getUser();
    let isAdminUser = false;
    if (authUser) {
      const { data } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', authUser.id)
        .maybeSingle();
      isAdminUser = !!data;
    }

    successHaptic();

    // Check if user still needs onboarding
    if (authUser && !isAdminUser) {
      const completed = await hasCompletedOnboarding(authUser.id);
      if (!completed) {
        await playSuccessTransition('/(auth)/onboarding');
        return;
      }
    }

    await playSuccessTransition(isAdminUser ? '/admin/dashboard' : '/(tabs)');
  };

  const offerBiometricSetup = async (loginEmail: string, loginPassword: string) => {
    const available = await isBiometricAvailable();
    const alreadyEnabled = await isBiometricLoginEnabled();
    if (!available || alreadyEnabled) return;

    const label = await getBiometricLabel();
    Alert.alert(
      `Enable ${label}?`,
      `Would you like to use ${label} to log in next time?`,
      [
        { text: 'Not Now', style: 'cancel' },
        {
          text: 'Enable',
          onPress: async () => {
            await saveBiometricCredentials(loginEmail, loginPassword);
          },
        },
      ]
    );
  };

  const handleBiometricLogin = async () => {
    setLoading(true);
    setErrors({});
    try {
      const success = await authenticateWithBiometrics(`Log in to PullUp with ${biometricLabel}`);
      if (!success) {
        setLoading(false);
        return;
      }

      const credentials = await getBiometricCredentials();
      if (!credentials) {
        setErrors({ general: 'Biometric credentials not found. Please log in with your email and password.' });
        setLoading(false);
        return;
      }

      await signIn(credentials.email, credentials.password);
      await authAudit.login(true);

      // Persist email for "Welcome back"
      AsyncStorage.setItem(LAST_EMAIL_KEY, credentials.email).catch(() => {});

      await navigateAfterLogin();
    } catch (error: any) {
      await authAudit.login(false);
      errorHaptic();
      triggerShake();
      setErrors({ general: error.message || 'Biometric login failed. Please try with email and password.' });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setOauthLoading('google');
    setErrors({});
    try {
      await signInWithGoogle();
      successHaptic();
      await navigateAfterLogin();
    } catch (error: any) {
      if (error.message !== 'Sign-in was cancelled.') {
        errorHaptic();
        setErrors({ general: error.message || 'Google sign-in failed. Please try again.' });
      }
    } finally {
      setOauthLoading(null);
    }
  };

  const handleAppleLogin = async () => {
    setOauthLoading('apple');
    setErrors({});
    try {
      await signInWithApple();
      successHaptic();
      await navigateAfterLogin();
    } catch (error: any) {
      // Apple throws ERR_REQUEST_CANCELED when user dismisses the dialog
      const msg = error?.message || '';
      if (!msg.includes('cancel') && !msg.includes('ERR_REQUEST_CANCELED')) {
        errorHaptic();
        setErrors({ general: msg || 'Apple sign-in failed. Please try again.' });
      }
    } finally {
      setOauthLoading(null);
    }
  };

  const startThrottleCountdown = (ms: number) => {
    if (throttleTimer.current) clearInterval(throttleTimer.current);
    setThrottleSeconds(Math.ceil(ms / 1000));
    throttleTimer.current = setInterval(() => {
      setThrottleSeconds(prev => {
        if (prev <= 1) {
          if (throttleTimer.current) clearInterval(throttleTimer.current);
          throttleTimer.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleLogin = async () => {
    // Check rate limit
    if (isRateLimited('auth:login')) {
      const resetMs = getResetTime('auth:login');
      startThrottleCountdown(resetMs);
      errorHaptic();
      triggerShake();
      return;
    }

    // Mark all fields as touched and validate
    setTouched({ email: true, password: true });
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    const newErrors = { email: emailError, password: passwordError, general: undefined };
    setErrors(newErrors);

    if (emailError || passwordError) {
      errorHaptic();
      triggerShake();
      return;
    }

    setLoading(true);
    try {
      await signIn(email, password);
      await authAudit.login(true);

      // Persist email for "Welcome back" on next visit
      AsyncStorage.setItem(LAST_EMAIL_KEY, email).catch(() => {});

      // Offer biometric setup (non-blocking — alert appears after navigation)
      offerBiometricSetup(email, password);

      await navigateAfterLogin();
    } catch (error: any) {
      await authAudit.login(false);
      errorHaptic();
      triggerShake();
      setErrors(prev => ({ ...prev, general: error.message || 'Login failed. Please try again.' }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#0a1a10', '#132b1a', '#183322', '#132b1a', '#0a1a10']}
        locations={[0, 0.25, 0.5, 0.75, 1]}
        style={StyleSheet.absoluteFill}
      />
      <BackgroundParticles />

      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Hero / Branding */}
          <Animated.View style={[styles.heroSection, animStyle(logoAnim, 40)]}>
            <View style={styles.iconContainer}>
              <Image
                source={require('../../assets/icon.png')}
                style={styles.appIcon}
                contentFit="contain"
              />
            </View>
          </Animated.View>

          <Animated.Text style={[styles.title, animStyle(titleAnim)]} accessibilityRole="header">
            PullUp
          </Animated.Text>
          <Animated.Text style={[styles.subtitle, animStyle(subtitleAnim)]}>
            {isReturningUser ? 'Welcome back! Ready to play?' : 'Login to join the game'}
          </Animated.Text>

          {/* Throttle banner */}
          {throttleSeconds > 0 && (
            <Animated.View style={[styles.throttleBanner, animStyle(formAnim, 10)]}>
              <Ionicons name="time-outline" size={18} color="#FF9500" />
              <Text style={styles.throttleBannerText}>
                Too many attempts. Try again in {throttleSeconds}s
              </Text>
            </Animated.View>
          )}

          {/* General error banner */}
          {errors.general && throttleSeconds === 0 && (
            <Animated.View style={[styles.errorBanner, animStyle(formAnim, 10)]}>
              <Ionicons name="alert-circle" size={18} color="#FF453A" />
              <Text style={styles.errorBannerText}>{errors.general}</Text>
            </Animated.View>
          )}

          {/* Form */}
          <Animated.View style={[styles.formContainer, animStyle(formAnim, 20), { transform: [...(animStyle(formAnim, 20).transform), { translateX: shakeAnim }] }]}>
            {/* Email Input */}
            <View style={[
              styles.inputWrapper,
              focusedField === 'email' && styles.inputWrapperFocused,
              touched.email && errors.email && styles.inputWrapperError,
            ]}>
              <Ionicons name="mail-outline" size={20} color={touched.email && errors.email ? '#FF453A' : focusedField === 'email' ? '#34C759' : 'rgba(255,255,255,0.45)'} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Email"
                placeholderTextColor="rgba(255,255,255,0.35)"
                value={email}
                onChangeText={handleEmailChange}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Email address"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                onFocus={() => setFocusedField('email')}
                onBlur={() => handleBlur('email')}
              />
            </View>
            {touched.email && errors.email && (
              <Text style={styles.errorText}>{errors.email}</Text>
            )}

            {/* Password Input */}
            <View style={[
              styles.inputWrapper,
              focusedField === 'password' && styles.inputWrapperFocused,
              touched.password && errors.password && styles.inputWrapperError,
            ]}>
              <Ionicons name="lock-closed-outline" size={20} color={touched.password && errors.password ? '#FF453A' : focusedField === 'password' ? '#34C759' : 'rgba(255,255,255,0.45)'} style={styles.inputIcon} />
              <TextInput
                ref={passwordRef}
                style={styles.input}
                placeholder="Password"
                placeholderTextColor="rgba(255,255,255,0.35)"
                value={password}
                onChangeText={handlePasswordChange}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                accessibilityLabel="Password"
                textContentType="password"
                returnKeyType="done"
                onSubmitEditing={handleLogin}
                onFocus={() => setFocusedField('password')}
                onBlur={() => handleBlur('password')}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeButton}
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                accessibilityRole="button"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={touched.password && errors.password ? '#FF453A' : focusedField === 'password' ? '#34C759' : 'rgba(255,255,255,0.45)'}
                />
              </TouchableOpacity>
            </View>
            {touched.password && errors.password && (
              <Text style={styles.errorText}>{errors.password}</Text>
            )}
          </Animated.View>

          {/* Forgot Password */}
          <Animated.View style={[styles.forgotRow, animStyle(formAnim, 15)]}>
            <TouchableOpacity
              onPress={() => router.push('/(auth)/forgot-password')}
              accessibilityRole="link"
              accessibilityLabel="Forgot your password?"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>
          </Animated.View>

          {/* Login Button */}
          <Animated.View style={[
            { transform: [{ scale: buttonScale }] },
            animStyle(buttonAnim, 20),
          ]}>
            <Animated.View style={[
              formReady && {
                shadowColor: '#34C759',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: glowShadowOpacity,
                shadowRadius: glowShadowRadius,
                elevation: 12,
                borderRadius: 14,
              },
            ]}>
            <TouchableOpacity
              onPress={handleLogin}
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              disabled={loading || throttleSeconds > 0}
              activeOpacity={0.9}
              accessibilityRole="button"
              accessibilityLabel={throttleSeconds > 0 ? `Login disabled, try again in ${throttleSeconds} seconds` : loading ? 'Logging in' : 'Login'}
              accessibilityState={{ disabled: loading || throttleSeconds > 0 }}
            >
              <LinearGradient
                colors={loading || throttleSeconds > 0 ? ['#3a5a3a', '#2a4a2a'] : ['#1B7A42', '#34C759']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.button}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Login</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
            </Animated.View>
          </Animated.View>

          {/* Biometric Login */}
          {biometricAvailable && (
            <Animated.View style={[styles.biometricSection, animStyle(buttonAnim, 15)]}>
              <TouchableOpacity
                onPress={handleBiometricLogin}
                disabled={loading}
                style={styles.biometricButton}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Log in with ${biometricLabel}`}
              >
                <Ionicons name={biometricIconName as any} size={22} color="#34C759" />
                <Text style={styles.biometricText}>Log in with {biometricLabel}</Text>
              </TouchableOpacity>
            </Animated.View>
          )}

          {/* Divider */}
          <Animated.View style={[styles.dividerRow, animStyle(footerAnim, 10)]}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </Animated.View>

          {/* Social Login Buttons */}
          <Animated.View style={[styles.socialSection, animStyle(footerAnim, 10)]}>
            <TouchableOpacity
              onPress={handleGoogleLogin}
              disabled={loading || oauthLoading !== null}
              style={styles.socialButton}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
            >
              {oauthLoading === 'google' ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="logo-google" size={20} color="#fff" />
                  <Text style={styles.socialButtonText}>Google</Text>
                </>
              )}
            </TouchableOpacity>

            {appleAvailable && (
              <TouchableOpacity
                onPress={handleAppleLogin}
                disabled={loading || oauthLoading !== null}
                style={styles.socialButton}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Continue with Apple"
              >
                {oauthLoading === 'apple' ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="logo-apple" size={20} color="#fff" />
                    <Text style={styles.socialButtonText}>Apple</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </Animated.View>

          {/* Footer */}
          <Animated.View style={[styles.footerSection, animStyle(footerAnim, 10)]}>
            <TouchableOpacity
              onPress={() => router.push('/(auth)/signup')}
              style={styles.linkButton}
              accessibilityRole="link"
              accessibilityLabel="Don't have an account? Go to sign up"
            >
              <Text style={styles.linkText}>
                Don't have an account?{' '}
                <Text style={styles.linkTextBold}>Sign Up</Text>
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
      </TouchableWithoutFeedback>

      {/* Success Transition Overlay */}
      <Animated.View
        style={[
          styles.successOverlay,
          {
            opacity: successOverlayAnim,
            pointerEvents: 'none',
          },
        ]}
      >
        <Animated.View style={{ transform: [{ scale: successIconScale }] }}>
          <View style={styles.successIconCircle}>
            <Ionicons name="checkmark" size={48} color="#fff" />
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1a10',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 60,
  },

  // Hero
  heroSection: {
    alignItems: 'center',
    marginBottom: 16,
  },
  iconContainer: {
    width: 90,
    height: 90,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.06)',
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 12,
  },
  appIcon: {
    width: 90,
    height: 90,
  },

  // Typography
  title: {
    fontSize: 44,
    fontWeight: '800',
    textAlign: 'center',
    color: '#fff',
    letterSpacing: 1,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 36,
    letterSpacing: 0.3,
  },

  // Form
  formContainer: {
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    marginBottom: 14,
    paddingHorizontal: 14,
  },
  inputWrapperFocused: {
    borderColor: '#34C759',
    backgroundColor: 'rgba(27, 122, 66, 0.08)',
  },
  inputWrapperError: {
    borderColor: '#FF453A',
    backgroundColor: 'rgba(255, 69, 58, 0.06)',
  },
  errorText: {
    color: '#FF453A',
    fontSize: 12,
    fontWeight: '500',
    marginTop: -8,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  throttleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 149, 0, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 149, 0, 0.25)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 10,
  },
  throttleBannerText: {
    flex: 1,
    color: '#FF9500',
    fontSize: 14,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 69, 58, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.25)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 10,
  },
  errorBannerText: {
    flex: 1,
    color: '#FF453A',
    fontSize: 14,
    fontWeight: '500',
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 16,
    color: '#fff',
  },
  eyeButton: {
    padding: 4,
    marginLeft: 8,
  },

  // Forgot password
  forgotRow: {
    alignItems: 'flex-end',
    marginBottom: 18,
    marginTop: -4,
  },
  forgotText: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 14,
    fontWeight: '500',
  },

  // Button
  button: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#1B7A42',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  buttonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.5,
  },

  // Success Overlay
  successOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0a1a10',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  successIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 16,
  },

  // Biometric
  biometricSection: {
    alignItems: 'center',
    marginTop: 18,
  },
  biometricButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(27, 122, 66, 0.25)',
    backgroundColor: 'rgba(27, 122, 66, 0.08)',
    gap: 10,
  },
  biometricText: {
    color: '#34C759',
    fontSize: 15,
    fontWeight: '600',
  },

  // Divider
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  dividerText: {
    marginHorizontal: 16,
    color: 'rgba(255,255,255,0.35)',
    fontSize: 13,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  // Social Login
  socialSection: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    marginBottom: 24,
  },
  socialButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    gap: 8,
  },
  socialButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },

  // Footer
  footerSection: {
    alignItems: 'center',
  },
  linkButton: {
    paddingVertical: 8,
  },
  linkText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 15,
  },
  linkTextBold: {
    color: '#34C759',
    fontWeight: '700',
  },
});
