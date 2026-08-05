import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/** Matches `web/styles.css` pitch tokens */
export const CHAT_PITCH_BASE = '#083916';
const PITCH_DARK = '#083916';
const PITCH_MID = '#0d4f20';
const LINE = 'rgba(255,255,255,0.13)';

const STRIPE_COUNT = 16;

const { width: SW, height: SH } = Dimensions.get('window');

/**
 * Soccer-pitch style backdrop (stripes, vignette, touchline, halfway, center circle)
 * for chat screens — aligned with the marketing site `body::before` / `body::after` look.
 */
export function ChatPitchBackground() {
  const circleSize = Math.min(SW, SH) * 0.34;

  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      <View style={[StyleSheet.absoluteFillObject, { flexDirection: 'row' }]}>
        {Array.from({ length: STRIPE_COUNT }).map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              backgroundColor: i % 2 === 0 ? PITCH_DARK : PITCH_MID,
            }}
          />
        ))}
      </View>

      <LinearGradient
        colors={['rgba(3,12,5,0.62)', 'rgba(3,12,5,0.22)', 'rgba(3,12,5,0.68)']}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />

      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            marginHorizontal: 12,
            marginVertical: 14,
            borderRadius: 3,
            borderWidth: 1.5,
            borderColor: LINE,
            opacity: 0.48,
          },
        ]}
      />

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: '10%',
          right: '10%',
          top: '50%',
          height: 2,
          marginTop: -1,
          backgroundColor: LINE,
          opacity: 0.32,
        }}
      />

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: circleSize,
          height: circleSize,
          borderRadius: circleSize / 2,
          borderWidth: 1.5,
          borderColor: LINE,
          opacity: 0.32,
          left: '50%',
          top: '50%',
          marginLeft: -circleSize / 2,
          marginTop: -circleSize / 2,
        }}
      />
    </View>
  );
}
