import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  submitContentReport,
  REPORT_CATEGORY_OPTIONS,
  ContentReportTargetType,
  ContentReportCategory,
} from '../services/contentReports';
import { mediumHaptic, successHaptic } from '../utils/haptics';
import { Colors } from '../styles/typography';

interface ReportContentModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  targetType: ContentReportTargetType;
  targetId: string;
  subjectUserId?: string | null;
  onSubmitted?: () => void;
}

export function ReportContentModal({
  visible,
  onClose,
  title,
  subtitle,
  targetType,
  targetId,
  subjectUserId,
  onSubmitted,
}: ReportContentModalProps) {
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<ContentReportCategory | null>(null);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setCategory(null);
    setDetails('');
    setError(null);
    setSubmitting(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!category) {
      setError('Choose a category.');
      return;
    }
    mediumHaptic();
    setSubmitting(true);
    setError(null);
    const result = await submitContentReport({
      targetType,
      targetId,
      category,
      details: details.trim() || undefined,
      subjectUserId,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    successHaptic();
    onSubmitted?.();
    reset();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[styles.root, { paddingTop: insets.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} hitSlop={12} accessibilityRole="button">
            <Text style={styles.headerCancel}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          <View style={{ width: 56 }} />
        </View>

        {subtitle ? (
          <Text style={styles.subtitle}>{subtitle}</Text>
        ) : null}

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.sectionLabel}>What is going on?</Text>
          {REPORT_CATEGORY_OPTIONS.map((opt) => {
            const selected = category === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[styles.optionRow, selected && styles.optionRowSelected]}
                onPress={() => {
                  mediumHaptic();
                  setCategory(opt.value);
                  setError(null);
                }}
                activeOpacity={0.85}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                  color={selected ? '#34C759' : 'rgba(255,255,255,0.35)'}
                />
                <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          <Text style={[styles.sectionLabel, { marginTop: 20 }]}>Details (optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Add context to help our team review…"
            placeholderTextColor="rgba(255,255,255,0.35)"
            multiline
            maxLength={2000}
            value={details}
            onChangeText={setDetails}
            textAlignVertical="top"
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(16, insets.bottom) }]}>
          <TouchableOpacity
            style={[styles.submitBtn, (!category || submitting) && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={!category || submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitBtnText}>Submit report</Text>
            )}
          </TouchableOpacity>
          <Text style={styles.footerHint}>
            Reports are reviewed by moderators. False reports may affect your account.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0a1a10',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  headerCancel: {
    color: Colors.textGreenMid,
    fontSize: 16,
    fontWeight: '600',
    width: 56,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 14,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 4,
    lineHeight: 20,
  },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 24 },
  sectionLabel: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionRowSelected: {
    borderColor: 'rgba(52,199,89,0.45)',
    backgroundColor: 'rgba(52,199,89,0.08)',
  },
  optionLabel: {
    flex: 1,
    color: 'rgba(255,255,255,0.85)',
    fontSize: 16,
  },
  optionLabelSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  input: {
    minHeight: 100,
    borderRadius: 12,
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    color: '#fff',
    fontSize: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  errorText: {
    color: '#FF6B6B',
    marginTop: 12,
    fontSize: 14,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  submitBtn: {
    backgroundColor: '#34C759',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.45,
  },
  submitBtnText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  footerHint: {
    marginTop: 12,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.35)',
    fontSize: 12,
    lineHeight: 17,
  },
});
