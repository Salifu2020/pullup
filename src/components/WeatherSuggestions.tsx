import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocation } from '../../src/contexts/LocationContext';
import { fetchHourlyForecast, weatherCodeToLabel, WeatherAtTime } from '../services/weather';
import { T, Colors, FontSize, FontWeight } from '../styles/typography';

interface WeatherSuggestion {
  message: string;
  icon: string;
  color: string;
}

const SPORT_SUGGESTIONS: Record<string, { good: string[]; bad: string[]; icon: string; color: string }> = {
  soccer: {
    good: ['Clear', 'Mainly clear', 'Partly cloudy'],
    bad: ['Rain', 'Rain showers', 'Thunderstorm', 'Snow'],
    icon: 'football',
    color: '#4CAF50',
  },
  basketball: {
    good: ['Clear', 'Mainly clear', 'Partly cloudy'],
    bad: ['Rain', 'Thunderstorm'],
    icon: 'basketball',
    color: '#FF9800',
  },
  tennis: {
    good: ['Clear', 'Mainly clear', 'Partly cloudy'],
    bad: ['Rain', 'Rain showers', 'Thunderstorm'],
    icon: 'tennisball',
    color: '#CDDC39',
  },
  volleyball: {
    good: ['Clear', 'Mainly clear', 'Partly cloudy'],
    bad: ['Rain', 'Rain showers', 'Thunderstorm', 'Wind'],
    icon: 'fitness',
    color: '#2196F3',
  },
  'beach volleyball': {
    good: ['Clear', 'Mainly clear', 'Partly cloudy'],
    bad: ['Rain', 'Rain showers', 'Thunderstorm', 'Wind'],
    icon: 'sunny',
    color: '#03A9F4',
  },
  'table tennis': {
    good: ['Clear', 'Mainly clear', 'Partly cloudy'],
    bad: ['Rain', 'Thunderstorm'],
    icon: 'tennisball',
    color: '#9E9E9E',
  },
  default: {
    good: ['Clear', 'Mainly clear', 'Partly cloudy'],
    bad: ['Rain', 'Rain showers', 'Thunderstorm', 'Snow', 'Freezing rain'],
    icon: 'sunny',
    color: Colors.accent,
  },
};

function getSuggestionForWeather(weather: WeatherAtTime): WeatherSuggestion | null {
  const conditions = weather.label;
  const temp = weather.temperatureC;
  const precip = weather.precipitationProbability ?? 0;

  if (precip > 60) return null;
  if (temp < 5 || temp > 35) return null;

  const isGood = SPORT_SUGGESTIONS.default.good.some(g => conditions.includes(g));
  const isBad = SPORT_SUGGESTIONS.default.bad.some(b => conditions.includes(b));

  if (isBad) return null;
  if (isGood || precip < 20) {
    if (temp >= 15 && temp <= 25) {
      return {
        message: `Perfect weather for outdoor sports! ${temp}°C and ${conditions.toLowerCase()}`,
        icon: 'sunny',
        color: Colors.accent,
      };
    }
    if (temp >= 10 && temp < 15) {
      return {
        message: `Great day for a run! ${temp}°C — grab an extra layer`,
        icon: 'thermometer',
        color: Colors.accentWarm,
      };
    }
    if (temp > 25 && temp <= 30) {
      return {
        message: `Warm out there — stay hydrated! ${temp}°C`,
        icon: 'water',
        color: Colors.info,
      };
    }
  }

  return null;
}

export function WeatherSuggestions() {
  const { location } = useLocation();
  const [suggestion, setSuggestion] = useState<WeatherSuggestion | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!location?.coords) return;

    let isMounted = true;
    setLoading(true);

    const checkWeather = async () => {
      try {
        const { latitude, longitude } = location.coords;
        const hourly = await fetchHourlyForecast(latitude, longitude);
        
        if (!isMounted) return;

        const now = new Date();
        const currentHour = now.getHours();
        
        let weather: WeatherAtTime | null = null;
        for (let i = 0; i < hourly.time.length; i++) {
          const t = new Date(hourly.time[i]);
          if (t.getHours() === currentHour && t.toDateString() === now.toDateString()) {
            weather = {
              timeISO: hourly.time[i],
              temperatureC: hourly.temperature_2m[i],
              temperatureF: (hourly.temperature_2m[i] * 9) / 5 + 32,
              precipitationProbability: hourly.precipitation_probability?.[i],
              weatherCode: hourly.weathercode[i],
              label: weatherCodeToLabel(hourly.weathercode[i]),
            };
            break;
          }
        }

        if (!weather && hourly.time.length > 0) {
          const idx = Math.min(currentHour, hourly.time.length - 1);
          weather = {
            timeISO: hourly.time[idx],
            temperatureC: hourly.temperature_2m[idx],
            temperatureF: (hourly.temperature_2m[idx] * 9) / 5 + 32,
            precipitationProbability: hourly.precipitation_probability?.[idx],
            weatherCode: hourly.weathercode[idx],
            label: weatherCodeToLabel(hourly.weathercode[idx]),
          };
        }

        if (weather && isMounted) {
          const sug = getSuggestionForWeather(weather);
          setSuggestion(sug);
        }
      } catch (error) {
        console.warn('WeatherSuggestions error:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    checkWeather();

    return () => { isMounted = false; };
  }, [location?.coords?.latitude, location?.coords?.longitude]);

  if (loading || !suggestion) return null;

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.card} activeOpacity={0.8}>
        <View style={[styles.iconCircle, { backgroundColor: `${suggestion.color}20` }]}>
          <Ionicons name={suggestion.icon as any} size={20} color={suggestion.color} />
        </View>
        <View style={styles.content}>
          <Text style={styles.message}>{suggestion.message}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  content: {
    flex: 1,
    marginRight: 8,
  },
  message: {
    ...T.body,
    color: Colors.textPrimary,
    fontWeight: FontWeight.medium,
  },
});
