import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useStripe } from '@stripe/stripe-react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../services/supabase';
import { createPaymentIntent, confirmPaymentAndJoin } from '../services/runPayments';
import { isRateLimited, getResetTime } from '../services/rateLimit';
import { successHaptic } from '../utils/haptics';
import Constants from 'expo-constants';

interface PayToJoinModalProps {
  visible: boolean;
  onClose: () => void;
  runId: string;
  priceCents: number;
  facilityName?: string;
  onSuccess: () => void;
}

export function PayToJoinModal(props: PayToJoinModalProps) {
  if (Constants.appOwnership === 'expo') {
    return <PayToJoinExpoGoNotice {...props} />;
  }
  return <PayToJoinStripeSheet {...props} />;
}

function PayToJoinExpoGoNotice({
  visible,
  onClose,
  priceCents,
  facilityName,
}: PayToJoinModalProps) {
  const priceDisplay = `$${(priceCents / 100).toFixed(2)}`;
  return (
    <Modal visible={visible} transparent animationType="slide">
      <BlurView style={styles.overlay} intensity={40} tint="dark">
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Payment Required</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color="#999" />
            </TouchableOpacity>
          </View>
          {facilityName ? <Text style={styles.subtitle}>{facilityName}</Text> : null}
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Entry fee</Text>
            <Text style={styles.priceAmount}>{priceDisplay}</Text>
          </View>
          <Text style={styles.errorText}>
            Card checkout needs a development or store build. Expo Go does not include Stripe.
          </Text>
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>Close</Text>
          </TouchableOpacity>
        </View>
      </BlurView>
    </Modal>
  );
}

function PayToJoinStripeSheet({
  visible,
  onClose,
  runId,
  priceCents,
  facilityName,
  onSuccess,
}: PayToJoinModalProps) {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priceDisplay = `$${(priceCents / 100).toFixed(2)}`;

  const handlePay = async () => {
    if (isRateLimited('run:join')) {
      setError(`Too many attempts. Please wait ${Math.ceil(getResetTime('run:join') / 1000)} seconds.`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data: { session }, error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError || !session?.access_token) {
        throw new Error('Session expired. Please sign in again.');
      }
      const token = session.access_token;
      const { client_secret } = await createPaymentIntent(runId, token);
      const { error: initError } = await initPaymentSheet({
        paymentIntentClientSecret: client_secret,
        merchantDisplayName: 'PullUp',
      });
      if (initError) {
        throw new Error(initError.message);
      }
      const { error: presentError } = await presentPaymentSheet();
      if (presentError) {
        if (presentError.code === 'Canceled') {
          setLoading(false);
          return;
        }
        throw new Error(presentError.message);
      }
      const result = await confirmPaymentAndJoin(
        client_secret.split('_secret_')[0],
        token
      );
      if (result.success) {
        successHaptic();
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      const msg = err?.message ?? 'Payment failed';
      setError(msg);
      if (
        msg.includes('Stripe not configured') ||
        msg.includes('STRIPE_SECRET_KEY')
      ) {
        Alert.alert(
          'Payment Not Available',
          'Payments are not configured yet. Please contact support.'
        );
      }
      if (msg.includes('Session expired')) {
        Alert.alert(
          'Session Expired',
          'Please sign in again to continue.',
          [{ text: 'OK', onPress: onClose }]
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <BlurView style={styles.overlay} intensity={40} tint="dark">
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Payment Required</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color="#999" />
            </TouchableOpacity>
          </View>
          {facilityName && (
            <Text style={styles.subtitle}>{facilityName}</Text>
          )}
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Entry fee</Text>
            <Text style={styles.priceAmount}>{priceDisplay}</Text>
          </View>
          {error && (
            <Text style={styles.errorText}>{error}</Text>
          )}
          <TouchableOpacity
            style={[styles.payButton, loading && styles.payButtonDisabled]}
            onPress={handlePay}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="card" size={20} color="#fff" />
                <Text style={styles.payButtonText}>Pay {priceDisplay} & Join</Text>
              </>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </BlurView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0d2618',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
  },
  closeBtn: {
    padding: 4,
  },
  requiredNote: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 20,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.06)',
    padding: 16,
    borderRadius: 14,
    marginBottom: 20,
  },
  priceLabel: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.7)',
  },
  priceAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: '#34C759',
  },
  errorText: {
    fontSize: 13,
    color: '#FF3B30',
    marginBottom: 12,
    textAlign: 'center',
  },
  payButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#34C759',
    paddingVertical: 16,
    borderRadius: 14,
    marginBottom: 12,
  },
  payButtonDisabled: {
    opacity: 0.7,
  },
  payButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#fff',
  },
  cancelBtn: {
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.5)',
  },
});
