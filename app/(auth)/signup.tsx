import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  Dimensions,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { useRouter } from 'expo-router';
import { lightHaptic, successHaptic, errorHaptic } from '../../src/utils/haptics';
import BackgroundParticles from '../../src/components/BackgroundParticles';
import { signInWithGoogle, signInWithApple, isAppleSignInAvailable } from '../../src/services/oauthLogin';
import { supabase } from '../../src/services/supabase';
import { hasCompletedOnboarding } from '../../src/services/onboarding';
import { isRateLimited, getResetTime } from '../../src/services/rateLimit';
import { authAudit } from '../../src/services/securityAudit';

const { width } = Dimensions.get('window');
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUpScreen() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ firstName?: string; lastName?: string; email?: string; password?: string; confirm?: string; general?: string }>({});
  const [touched, setTouched] = useState<{ firstName?: boolean; lastName?: boolean; email?: boolean; password?: boolean; confirm?: boolean }>({});
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'apple' | null>(null);
  const { signUp } = useAuth();
  const router = useRouter();

  // Input refs for keyboard chaining
  const lastNameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);

  // Animated values
  const headerAnim = useRef(new Animated.Value(0)).current;
  const subtitleAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(0)).current;
  const buttonAnim = useRef(new Animated.Value(0)).current;
  const footerAnim = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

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
      Animated.spring(headerAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(subtitleAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(formAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(buttonAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(footerAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
    ]).start();

    // Check Apple Sign-In availability
    isAppleSignInAvailable().then(setAppleAvailable);
  }, []);

  // Pulsing glow on button when form is ready
  const formReady = firstName.trim().length > 0 && lastName.trim().length > 0 && email.length > 0 && password.length >= 6 && confirmPassword.length > 0 && password === confirmPassword && !loading;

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

  // --- Validation ---
  const validateFirstName = (value: string) => {
    if (!value.trim()) return 'First name is required';
    return undefined;
  };

  const validateLastName = (value: string) => {
    if (!value.trim()) return 'Last name is required';
    return undefined;
  };

  const validateEmail = (value: string) => {
    if (!value) return 'Email is required';
    if (!EMAIL_REGEX.test(value)) return 'Enter a valid email address';
    return undefined;
  };

  const validatePassword = (value: string) => {
    if (!value) return 'Password is required';
    if (value.length < 6) return 'Must be at least 6 characters';
    return undefined;
  };

  const validateConfirm = (value: string, pw: string) => {
    if (!value) return 'Please confirm your password';
    if (value !== pw) return 'Passwords do not match';
    return undefined;
  };

  const handleFirstNameChange = (value: string) => {
    setFirstName(value);
    if (touched.firstName) {
      setErrors(prev => ({ ...prev, firstName: validateFirstName(value), general: undefined }));
    }
  };

  const handleLastNameChange = (value: string) => {
    setLastName(value);
    if (touched.lastName) {
      setErrors(prev => ({ ...prev, lastName: validateLastName(value), general: undefined }));
    }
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
    // Also re-validate confirm if it's been touched (password changed underneath)
    if (touched.confirm && confirmPassword) {
      setErrors(prev => ({ ...prev, confirm: validateConfirm(confirmPassword, value) }));
    }
  };

  const handleConfirmChange = (value: string) => {
    setConfirmPassword(value);
    if (touched.confirm) {
      setErrors(prev => ({ ...prev, confirm: validateConfirm(value, password), general: undefined }));
    }
  };

  const handleBlur = (field: 'firstName' | 'lastName' | 'email' | 'password' | 'confirm') => {
    setFocusedField(null);
    setTouched(prev => ({ ...prev, [field]: true }));
    if (field === 'firstName') {
      setErrors(prev => ({ ...prev, firstName: validateFirstName(firstName) }));
    } else if (field === 'lastName') {
      setErrors(prev => ({ ...prev, lastName: validateLastName(lastName) }));
    } else if (field === 'email') {
      setErrors(prev => ({ ...prev, email: validateEmail(email) }));
    } else if (field === 'password') {
      setErrors(prev => ({ ...prev, password: validatePassword(password) }));
    } else {
      setErrors(prev => ({ ...prev, confirm: validateConfirm(confirmPassword, password) }));
    }
  };

  // --- Password strength ---
  const getPasswordStrength = (): { label: string; color: string; width: string } => {
    if (!password) return { label: '', color: 'transparent', width: '0%' };
    if (password.length < 6) return { label: 'Too short', color: '#FF453A', width: '20%' };
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasNumber = /\d/.test(password);
    const hasSpecial = /[^A-Za-z0-9]/.test(password);
    const score = [hasUpper, hasLower, hasNumber, hasSpecial, password.length >= 10].filter(Boolean).length;
    if (score <= 2) return { label: 'Weak', color: '#FF9500', width: '40%' };
    if (score <= 3) return { label: 'Fair', color: '#FFD60A', width: '60%' };
    if (score <= 4) return { label: 'Good', color: '#30D158', width: '80%' };
    return { label: 'Strong', color: '#34C759', width: '100%' };
  };

  const passwordStrength = getPasswordStrength();

  const navigateAfterOAuth = async () => {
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
        router.replace('/(auth)/onboarding');
        return;
      }
    }

    if (isAdminUser) {
      router.replace('/admin/dashboard');
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleGoogleSignUp = async () => {
    setOauthLoading('google');
    setErrors({});
    try {
      await signInWithGoogle();
      await navigateAfterOAuth();
    } catch (error: any) {
      if (error.message !== 'Sign-in was cancelled.') {
        errorHaptic();
        setErrors({ general: error.message || 'Google sign-in failed. Please try again.' });
      }
    } finally {
      setOauthLoading(null);
    }
  };

  const handleAppleSignUp = async () => {
    setOauthLoading('apple');
    setErrors({});
    try {
      await signInWithApple();
      await navigateAfterOAuth();
    } catch (error: any) {
      const msg = error?.message || '';
      if (!msg.includes('cancel') && !msg.includes('ERR_REQUEST_CANCELED')) {
        errorHaptic();
        setErrors({ general: msg || 'Apple sign-in failed. Please try again.' });
      }
    } finally {
      setOauthLoading(null);
    }
  };

  const handleSignUp = async () => {
    // Mark all as touched
    setTouched({ firstName: true, lastName: true, email: true, password: true, confirm: true });
    const firstNameError = validateFirstName(firstName);
    const lastNameError = validateLastName(lastName);
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    const confirmError = validateConfirm(confirmPassword, password);
    const newErrors = { firstName: firstNameError, lastName: lastNameError, email: emailError, password: passwordError, confirm: confirmError, general: undefined };
    setErrors(newErrors);

    if (firstNameError || lastNameError || emailError || passwordError || confirmError) {
      errorHaptic();
      triggerShake();
      return;
    }

    setLoading(true);
    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`;
      await signUp(email, password, fullName);
      await authAudit.login(true);
      successHaptic();
      Alert.alert(
        'Success',
        'Account created! Please check your email to verify your account.',
        [
          {
            text: 'OK',
            onPress: () => router.replace('/(auth)/login'),
          },
        ]
      );
    } catch (error: any) {
      errorHaptic();
      triggerShake();
      setErrors(prev => ({ ...prev, general: error.message || 'Sign up failed. Please try again.' }));
    } finally {
      setLoading(false);
    }
  };

  const iconColor = (field: string) => {
    const t = touched[field as keyof typeof touched];
    const e = errors[field as keyof typeof errors];
    if (t && e) return '#FF453A';
    if (focusedField === field) return '#34C759';
    return 'rgba(255,255,255,0.45)';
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
          {/* Back button */}
          <Animated.View style={[styles.backRow, animStyle(headerAnim, 20)]}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.backButton}
              accessibilityLabel="Go back to login"
              accessibilityRole="button"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
          </Animated.View>

          {/* Header */}
          <Animated.View style={[styles.headerSection, animStyle(headerAnim, 40)]}>
            <View style={styles.headerIconRow}>
              <View style={styles.headerIconCircle}>
                <Ionicons name="person-add" size={28} color="#34C759" />
              </View>
            </View>
          </Animated.View>

          <Animated.Text style={[styles.title, animStyle(headerAnim)]} accessibilityRole="header">
            Create Account
          </Animated.Text>
          <Animated.Text style={[styles.subtitle, animStyle(subtitleAnim)]}>
            Join PullUp today
          </Animated.Text>

          {/* General error banner */}
          {errors.general && (
            <Animated.View style={[styles.errorBanner, animStyle(formAnim, 10)]}>
              <Ionicons name="alert-circle" size={18} color="#FF453A" />
              <Text style={styles.errorBannerText}>{errors.general}</Text>
            </Animated.View>
          )}

          {/* Form */}
          <Animated.View style={[styles.formContainer, animStyle(formAnim, 20), { transform: [...(animStyle(formAnim, 20).transform), { translateX: shakeAnim }] }]}>
            {/* Name Row */}
            <View style={styles.nameRow}>
              <View style={styles.nameFieldWrap}>
                <View style={[
                  styles.inputWrapper,
                  focusedField === 'firstName' && styles.inputWrapperFocused,
                  touched.firstName && errors.firstName && styles.inputWrapperError,
                ]}>
                  <Ionicons name="person-outline" size={20} color={iconColor('firstName')} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="First name"
                    placeholderTextColor="rgba(255,255,255,0.35)"
                    value={firstName}
                    onChangeText={handleFirstNameChange}
                    autoCapitalize="words"
                    autoCorrect={false}
                    accessibilityLabel="First name"
                    textContentType="givenName"
                    returnKeyType="next"
                    onSubmitEditing={() => lastNameRef.current?.focus()}
                    onFocus={() => setFocusedField('firstName')}
                    onBlur={() => handleBlur('firstName')}
                  />
                </View>
                {touched.firstName && errors.firstName && (
                  <Text style={styles.errorText}>{errors.firstName}</Text>
                )}
              </View>
              <View style={styles.nameFieldWrap}>
                <View style={[
                  styles.inputWrapper,
                  focusedField === 'lastName' && styles.inputWrapperFocused,
                  touched.lastName && errors.lastName && styles.inputWrapperError,
                ]}>
                  <TextInput
                    ref={lastNameRef}
                    style={styles.input}
                    placeholder="Last name"
                    placeholderTextColor="rgba(255,255,255,0.35)"
                    value={lastName}
                    onChangeText={handleLastNameChange}
                    autoCapitalize="words"
                    autoCorrect={false}
                    accessibilityLabel="Last name"
                    textContentType="familyName"
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                    onFocus={() => setFocusedField('lastName')}
                    onBlur={() => handleBlur('lastName')}
                  />
                </View>
                {touched.lastName && errors.lastName && (
                  <Text style={styles.errorText}>{errors.lastName}</Text>
                )}
              </View>
            </View>

            {/* Email Input */}
            <View style={[
              styles.inputWrapper,
              focusedField === 'email' && styles.inputWrapperFocused,
              touched.email && errors.email && styles.inputWrapperError,
            ]}>
              <Ionicons name="mail-outline" size={20} color={iconColor('email')} style={styles.inputIcon} />
              <TextInput
                ref={emailRef}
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
              <Ionicons name="lock-closed-outline" size={20} color={iconColor('password')} style={styles.inputIcon} />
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
                textContentType="newPassword"
                returnKeyType="next"
                onSubmitEditing={() => confirmPasswordRef.current?.focus()}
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
                  color={iconColor('password')}
                />
              </TouchableOpacity>
            </View>
            {touched.password && errors.password ? (
              <Text style={styles.errorText}>{errors.password}</Text>
            ) : password.length > 0 ? (
              <View style={styles.strengthRow}>
                <View style={styles.strengthBarBg}>
                  <View style={[styles.strengthBarFill, { width: passwordStrength.width as any, backgroundColor: passwordStrength.color }]} />
                </View>
                <Text style={[styles.strengthLabel, { color: passwordStrength.color }]}>{passwordStrength.label}</Text>
              </View>
            ) : null}

            {/* Confirm Password Input */}
            <View style={[
              styles.inputWrapper,
              focusedField === 'confirm' && styles.inputWrapperFocused,
              touched.confirm && errors.confirm && styles.inputWrapperError,
            ]}>
              <Ionicons name="shield-checkmark-outline" size={20} color={iconColor('confirm')} style={styles.inputIcon} />
              <TextInput
                ref={confirmPasswordRef}
                style={styles.input}
                placeholder="Confirm Password"
                placeholderTextColor="rgba(255,255,255,0.35)"
                value={confirmPassword}
                onChangeText={handleConfirmChange}
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                accessibilityLabel="Confirm password"
                textContentType="newPassword"
                returnKeyType="done"
                onSubmitEditing={handleSignUp}
                onFocus={() => setFocusedField('confirm')}
                onBlur={() => handleBlur('confirm')}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                style={styles.eyeButton}
                accessibilityLabel={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                accessibilityRole="button"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={iconColor('confirm')}
                />
              </TouchableOpacity>
            </View>
            {touched.confirm && errors.confirm && (
              <Text style={styles.errorText}>{errors.confirm}</Text>
            )}
          </Animated.View>

          {/* Sign Up Button */}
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
                onPress={handleSignUp}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                disabled={loading}
                activeOpacity={0.9}
                accessibilityRole="button"
                accessibilityLabel={loading ? 'Creating account' : 'Sign up'}
                accessibilityState={{ disabled: loading }}
              >
                <LinearGradient
                  colors={loading ? ['#3a5a3a', '#2a4a2a'] : ['#1B7A42', '#34C759']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.button}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.buttonText}>Create Account</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </Animated.View>
          </Animated.View>

          {/* Terms & Privacy */}
          <Animated.View style={[styles.termsSection, animStyle(buttonAnim, 10)]}>
            <Text style={styles.termsText}>
              By signing up, you agree to our{' '}
              <Text
                style={styles.termsLink}
                onPress={() => router.push('/terms-of-service')}
                accessibilityRole="link"
              >
                Terms of Service
              </Text>
              {' '}and{' '}
              <Text
                style={styles.termsLink}
                onPress={() => router.push('/privacy-policy')}
                accessibilityRole="link"
              >
                Privacy Policy
              </Text>
            </Text>
          </Animated.View>

          {/* Divider */}
          <Animated.View style={[styles.dividerRow, animStyle(footerAnim, 10)]}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or sign up with</Text>
            <View style={styles.dividerLine} />
          </Animated.View>

          {/* Social Sign Up Buttons */}
          <Animated.View style={[styles.socialSection, animStyle(footerAnim, 10)]}>
            <TouchableOpacity
              onPress={handleGoogleSignUp}
              disabled={loading || oauthLoading !== null}
              style={styles.socialButton}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Sign up with Google"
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
                onPress={handleAppleSignUp}
                disabled={loading || oauthLoading !== null}
                style={styles.socialButton}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Sign up with Apple"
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
              onPress={() => router.back()}
              style={styles.linkButton}
              accessibilityRole="link"
              accessibilityLabel="Already have an account? Go to login"
            >
              <Text style={styles.linkText}>
                Already have an account?{' '}
                <Text style={styles.linkTextBold}>Login</Text>
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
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
    paddingVertical: 40,
  },

  // Back
  backRow: {
    alignSelf: 'flex-start',
    marginBottom: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Header
  headerSection: {
    alignItems: 'center',
    marginBottom: 16,
  },
  headerIconRow: {
    alignItems: 'center',
  },
  headerIconCircle: {
    width: 70,
    height: 70,
    borderRadius: 22,
    backgroundColor: 'rgba(27, 122, 66, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(27, 122, 66, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1B7A42',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },

  // Typography
  title: {
    fontSize: 34,
    fontWeight: '800',
    textAlign: 'center',
    color: '#fff',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 32,
    letterSpacing: 0.3,
  },

  // Errors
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
  errorText: {
    color: '#FF453A',
    fontSize: 12,
    fontWeight: '500',
    marginTop: -8,
    marginBottom: 10,
    paddingHorizontal: 4,
  },

  // Form
  formContainer: {
    marginBottom: 8,
  },
  nameRow: {
    flexDirection: 'row',
    gap: 10,
  },
  nameFieldWrap: {
    flex: 1,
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

  // Password strength
  strengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -8,
    marginBottom: 10,
    paddingHorizontal: 4,
    gap: 10,
  },
  strengthBarBg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  strengthBarFill: {
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: 12,
    fontWeight: '600',
    minWidth: 55,
    textAlign: 'right',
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

  // Terms & Privacy
  termsSection: {
    alignItems: 'center',
    marginTop: 16,
    paddingHorizontal: 12,
  },
  termsText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.4)',
    textAlign: 'center',
    lineHeight: 20,
  },
  termsLink: {
    color: '#34C759',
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
