import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getRunFillProbability, RunFillPrediction } from '../services/runPrediction';

const MIN_SAMPLE_SIZE = 3;

interface FillProbabilityBadgeProps {
  runId: string;
  /** Optional: pass pre-fetched prediction to avoid extra request */
  prediction?: RunFillPrediction | null;
  variant?: 'compact' | 'full';
}

function getColor(probability: number): string {
  if (probability >= 70) return '#34C759';
  if (probability >= 50) return '#FF9500';
  return '#8E8E93';
}

export function FillProbabilityBadge({
  runId,
  prediction: initialPrediction,
  variant = 'compact',
}: FillProbabilityBadgeProps) {
  const [prediction, setPrediction] = useState<RunFillPrediction | null>(initialPrediction ?? null);

  useEffect(() => {
    if (initialPrediction !== undefined) {
      setPrediction(initialPrediction);
      return;
    }
    getRunFillProbability(runId).then(setPrediction);
  }, [runId, initialPrediction]);

  if (!prediction || prediction.sampleSize < MIN_SAMPLE_SIZE) return null;

  const color = getColor(prediction.fillProbability);
  if (variant === 'compact') {
    return (
      <View style={[styles.compactBadge, styles.compactBadgeMargin, { backgroundColor: color + '20', borderColor: color }]}>
        <Ionicons name="trending-up" size={12} color={color} />
        <Text style={[styles.compactText, { color }]}>
          {prediction.fillProbability}% likely to fill
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.fullBadge, { backgroundColor: color + '15', borderColor: color + '40' }]}>
      <Ionicons name="analytics-outline" size={18} color={color} />
      <View style={styles.fullContent}>
        <Text style={[styles.fullTitle, { color }]}>{prediction.fillProbability}% likely to fill</Text>
        <Text style={styles.fullSubtitle}>
          Based on {prediction.sampleSize} similar run{prediction.sampleSize !== 1 ? 's' : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  compactBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  compactBadgeMargin: {
    marginBottom: 6,
  },
  compactText: {
    fontSize: 11,
    fontWeight: '600',
  },
  fullBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  fullContent: {
    flex: 1,
  },
  fullTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  fullSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 2,
  },
});
