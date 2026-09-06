import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getWeatherAtTime, isBenignWeatherError, type WeatherAtTime } from '../services/weather';

type Size = 'sm' | 'md';

function codeToIcon(code: number): string {
  if (code === 0) return 'sunny-outline';
  if (code === 1 || code === 2) return 'partly-sunny-outline';
  if (code === 3) return 'cloud-outline';
  if (code === 45 || code === 48) return 'cloud-outline';
  if ([51, 53, 55, 56, 57].includes(code)) return 'rainy-outline';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rainy-outline';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow-outline';
  if ([95, 96, 99].includes(code)) return 'thunderstorm-outline';
  return 'cloud-outline';
}

export function WeatherBadge({
  lat,
  lon,
  timeISO,
  size = 'sm',
  showPrecip = false,
}: {
  lat: number;
  lon: number;
  timeISO: string;
  size?: Size;
  showPrecip?: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<WeatherAtTime | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    getWeatherAtTime({ lat, lon, timeISO })
      .then((w) => {
        if (mounted) setData(w);
      })
      .catch((e) => {
        // Rate limits / canceled navigations are expected; hide the badge quietly
        if (__DEV__ && !isBenignWeatherError(e)) {
          console.warn('WeatherBadge error:', e);
        }
        if (mounted) setData(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [lat, lon, timeISO]);

  const iconSize = size === 'sm' ? 14 : 18;
  const textSize = size === 'sm' ? 12 : 14;
  const padH = size === 'sm' ? 8 : 10;
  const padV = size === 'sm' ? 6 : 8;

  if (loading) {
    return (
      <View style={[styles.badge, { paddingHorizontal: padH, paddingVertical: padV }]}>
        <ActivityIndicator size="small" color="#5ac8fa" />
      </View>
    );
  }

  if (!data) return null;

  return (
    <View style={[styles.badge, { paddingHorizontal: padH, paddingVertical: padV }]}>
      <Ionicons name={codeToIcon(data.weatherCode) as any} size={iconSize} color="#5ac8fa" />
      <Text style={[styles.text, { fontSize: textSize }]}>
        {`${Math.round(data.temperatureF)}°F`}
      </Text>
      {showPrecip && typeof data.precipitationProbability === 'number' ? (
        <Text style={[styles.subText, { fontSize: textSize - 1 }]}>
          {`${Math.round(data.precipitationProbability)}%`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
  },
  text: {
    color: '#fff',
    fontWeight: '700',
  },
  subText: {
    color: 'rgba(255,255,255,0.75)',
    fontWeight: '600',
  },
});
