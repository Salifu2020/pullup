import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { 
  checkRunWeather, 
  WeatherAlert,
  WeatherAtTime,
  isBenignWeatherError,
} from '../services/weather';
import { getSeverityColor, getAlertTypeIcon } from '../services/rainCheck';

interface RainCheckBadgeProps {
  lat: number;
  lon: number;
  runTime: string;
  size?: 'sm' | 'md' | 'lg';
  showDetails?: boolean;
  onPress?: (alert: WeatherAlert) => void;
}

export function RainCheckBadge({
  lat,
  lon,
  runTime,
  size = 'sm',
  showDetails = false,
  onPress,
}: RainCheckBadgeProps) {
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState<WeatherAlert | null>(null);
  const [weather, setWeather] = useState<WeatherAtTime | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    checkRunWeather({ lat, lon, runTime })
      .then((result) => {
        if (mounted) {
          setWeather(result.weather);
          setAlert(result.alert);
        }
      })
      .catch((err) => {
        if (__DEV__ && !isBenignWeatherError(err)) {
          console.warn('RainCheckBadge error:', err);
        }
        if (mounted) {
          setAlert(null);
          setWeather(null);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [lat, lon, runTime]);

  // Don't show anything if loading or no alert
  if (loading) {
    if (size === 'sm') return null;
    return (
      <View style={[styles.badge, styles[`badge_${size}`]]}>
        <ActivityIndicator size="small" color="#FF9500" />
      </View>
    );
  }

  if (!alert) return null;

  const iconSize = size === 'sm' ? 14 : size === 'md' ? 18 : 22;
  const fontSize = size === 'sm' ? 11 : size === 'md' ? 13 : 15;
  const severityColor = getSeverityColor(alert.severity);

  const badge = (
    <View 
      style={[
        styles.badge, 
        styles[`badge_${size}`],
        { backgroundColor: `${severityColor}20`, borderColor: severityColor }
      ]}
    >
      <Ionicons 
        name={getAlertTypeIcon(alert.type) as any} 
        size={iconSize} 
        color={severityColor} 
      />
      {(showDetails || size !== 'sm') && (
        <Text style={[styles.text, { fontSize, color: severityColor }]}>
          {size === 'sm' ? alert.type.charAt(0).toUpperCase() : alert.title.replace(/[^\w\s]/g, '').trim()}
        </Text>
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={() => onPress(alert)} activeOpacity={0.7}>
        {badge}
      </TouchableOpacity>
    );
  }

  return badge;
}

interface RainCheckAlertCardProps {
  alert: WeatherAlert;
  weather?: WeatherAtTime;
  facilityName?: string;
  onDismiss?: () => void;
  onViewRun?: () => void;
}

export function RainCheckAlertCard({
  alert,
  weather,
  facilityName,
  onDismiss,
  onViewRun,
}: RainCheckAlertCardProps) {
  const severityColor = getSeverityColor(alert.severity);

  return (
    <View style={[styles.alertCard, { borderLeftColor: severityColor }]}>
      <View style={styles.alertHeader}>
        <View style={[styles.alertIconContainer, { backgroundColor: `${severityColor}20` }]}>
          <Ionicons 
            name={getAlertTypeIcon(alert.type) as any} 
            size={24} 
            color={severityColor} 
          />
        </View>
        <View style={styles.alertTitleContainer}>
          <Text style={styles.alertTitle}>{alert.title}</Text>
          {facilityName && (
            <Text style={styles.alertFacility}>{facilityName}</Text>
          )}
        </View>
        {onDismiss && (
          <TouchableOpacity onPress={onDismiss} style={styles.dismissButton}>
            <Ionicons name="close" size={20} color="#999" />
          </TouchableOpacity>
        )}
      </View>
      
      <Text style={styles.alertMessage}>{alert.message}</Text>
      
      {weather && (
        <View style={styles.weatherDetails}>
          <View style={styles.weatherItem}>
            <Ionicons name="thermometer-outline" size={16} color="rgba(255,255,255,0.6)" />
            <Text style={styles.weatherText}>{Math.round(weather.temperatureF)}°F</Text>
          </View>
          {weather.precipitationProbability !== undefined && (
            <View style={styles.weatherItem}>
              <Ionicons name="water-outline" size={16} color="rgba(255,255,255,0.6)" />
              <Text style={styles.weatherText}>{weather.precipitationProbability}% precip</Text>
            </View>
          )}
          <View style={styles.weatherItem}>
            <Ionicons name="cloud-outline" size={16} color="rgba(255,255,255,0.6)" />
            <Text style={styles.weatherText}>{weather.label}</Text>
          </View>
        </View>
      )}
      
      <View style={styles.alertActions}>
        {onViewRun && (
          <TouchableOpacity style={styles.viewRunButton} onPress={onViewRun}>
            <Text style={styles.viewRunText}>View Run</Text>
            <Ionicons name="chevron-forward" size={16} color="#34C759" />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  badge_sm: {
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  badge_md: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badge_lg: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  text: {
    fontWeight: '600',
  },
  // Alert Card styles
  alertCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  alertIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  alertTitleContainer: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  alertFacility: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 2,
  },
  dismissButton: {
    padding: 4,
  },
  alertMessage: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 20,
    marginBottom: 12,
  },
  weatherDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
    marginBottom: 12,
  },
  weatherItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  weatherText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
  },
  alertActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  viewRunButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewRunText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#34C759',
  },
});
