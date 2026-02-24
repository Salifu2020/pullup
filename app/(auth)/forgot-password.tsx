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
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/services/supabase';
import { lightHaptic, successHaptic, errorHaptic } from '../../src/utils/haptics';
import BackgroundParticles from '../../src/components/BackgroundParticles';
import { isRateLimited, getResetTime } from '../../src/services/rateLimit';
import { authAudit } from '../../src/services/securityAudit';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const router = useRouter();

  // Animated values
  const headerAnim = useRef(new Animated.Value(0)).current;
  const subtitleAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(0)).current;
  const buttonAnim = useRef(new Animated.Value(0)).current;
  const footerAnim = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const checkAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.stagger(120, [
      Animated.spring(headerAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(subtitleAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(formAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(buttonAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
      Animated.spring(footerAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
    ]).start();
  }, []);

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

  const playSuccessAnimation = () => {
    Animated.spring(checkAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 6 }).start();
  };

  const handleResetPassword = async () => {
    if (!email) {
      errorHaptic();
      Alert.alert('Error', 'Please enter your email address');
      return;
    }

    // Basic email format check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      errorHaptic();
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: undefined, // Uses Supabase default
      });

      if (error) throw error;

      await authAudit.passwordReset(email);
      successHaptic();
      setSent(true);
      playSuccessAnimation();
    } catch (error: any) {
      errorHaptic();
      Alert.alert('Error', error.message || 'Failed to send reset email. Please try again.');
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

          {/* Header Icon */}
          <Animated.View style={[styles.headerSection, animStyle(headerAnim, 40)]}>
            <View style={styles.headerIconCircle}>
              {sent ? (
                <Animated.View style={{
                  transform: [{ scale: checkAnim }],
                  opacity: checkAnim,
                }}>
                  <Ionicons name="checkmark-circle" size={36} color="#34C759" />
                </Animated.View>
              ) : (
                <Ionicons name="key-outline" size={32} color="#FF9500" />
              )}
            </View>
          </Animated.View>

          <Animated.Text style={[styles.title, animStyle(headerAnim)]} accessibilityRole="header">
            {sent ? 'Check Your Email' : 'Forgot Password?'}
          </Animated.Text>
          <Animated.Text style={[styles.subtitle, animStyle(subtitleAnim)]}>
            {sent
              ? `We've sent a password reset link to ${email}. Check your inbox and follow the instructions.`
              : "No worries! Enter the email address associated with your account and we'll send you a link to reset your password."
            }
          </Animated.Text>

          {sent ? (
            <>
              {/* Success state */}
              <Animated.View style={animStyle(buttonAnim, 20)}>
                {/* Back to Login Button */}
                <TouchableOpacity
                  onPress={() => router.replace('/(auth)/login')}
                  activeOpacity={0.9}
                  accessibilityRole="button"
                  accessibilityLabel="Back to Login"
                >
                  <LinearGradient
                    colors={['#1B7A42', '#34C759']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.button}
                  >
                    <Text style={styles.buttonText}>Back to Login</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </Animated.View>

              {/* Resend */}
              <Animated.View style={[styles.resendSection, animStyle(footerAnim, 10)]}>
                <TouchableOpacity
                  onPress={() => {
                    setSent(false);
                    checkAnim.setValue(0);
                  }}
                  style={styles.linkButton}
                  accessibilityRole="button"
                  accessibilityLabel="Didn't receive the email? Try again"
                >
                  <Text style={styles.linkText}>
                    Didn't receive it?{' '}
                    <Text style={styles.linkTextBold}>Try again</Text>
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            </>
          ) : (
            <>
              {/* Email Input */}
              <Animated.View style={[styles.formContainer, animStyle(formAnim, 20)]}>
                <View style={[styles.inputWrapper, focusedField === 'email' && styles.inputWrapperFocused]}>
                  <Ionicons name="mail-outline" size={20} color={focusedField === 'email' ? '#FF9500' : 'rgba(255,255,255,0.45)'} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Email"
                    placeholderTextColor="rgba(255,255,255,0.35)"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel="Email address"
                    textContentType="emailAddress"
                    returnKeyType="done"
                    onSubmitEditing={handleResetPassword}
                    autoFocus
                    onFocus={() => setFocusedField('email')}
                    onBlur={() => setFocusedField(null)}
                  />
                </View>
              </Animated.View>

              {/* Reset Button */}
              <Animated.View style={[{ transform: [{ scale: buttonScale }] }, animStyle(buttonAnim, 20)]}>
                <TouchableOpacity
                  onPress={handleResetPassword}
                  onPressIn={handlePressIn}
                  onPressOut={handlePressOut}
                  disabled={loading}
                  activeOpacity={0.9}
                  accessibilityRole="button"
                  accessibilityLabel={loading ? 'Sending reset link' : 'Send Reset Link'}
                  accessibilityState={{ disabled: loading }}
                >
                  <LinearGradient
                    colors={loading ? ['#4a6a9a', '#3a5580'] : ['#FF9500', '#FF6B00']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.button}
                  >
                    {loading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.buttonText}>Send Reset Link</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </Animated.View>

              {/* Back to Login link */}
              <Animated.View style={[styles.footerSection, animStyle(footerAnim, 10)]}>
                <TouchableOpacity
                  onPress={() => router.back()}
                  style={styles.linkButton}
                  accessibilityRole="link"
                  accessibilityLabel="Back to login"
                >
                  <Text style={styles.linkText}>
                    Remember your password?{' '}
                    <Text style={styles.linkTextBold}>Login</Text>
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            </>
          )}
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
  headerIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 149, 0, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 149, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF9500',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },

  // Typography
  title: {
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
    color: '#fff',
    letterSpacing: 0.3,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 15,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 32,
    lineHeight: 22,
    paddingHorizontal: 8,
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
    borderColor: '#FF9500',
    backgroundColor: 'rgba(255, 149, 0, 0.06)',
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

  // Button
  button: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#FF9500',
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

  // Footer
  footerSection: {
    alignItems: 'center',
    marginTop: 28,
  },
  resendSection: {
    alignItems: 'center',
    marginTop: 24,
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
