import { useEffect, useState } from 'react';
import { Run } from '../../types';
import { checkRunWeather, WeatherAlert, WeatherAtTime, isBenignWeatherError } from '../../services/weather';

export function useRunWeatherAlerts(run: Run | null) {
  const [weatherAlert, setWeatherAlert] = useState<WeatherAlert | null>(null);
  const [weatherData, setWeatherData] = useState<WeatherAtTime | null>(null);
  const [weatherAlertDismissed, setWeatherAlertDismissed] = useState(false);

  useEffect(() => {
    if (!run?.facility || run.status === 'completed' || run.status === 'cancelled') {
      setWeatherAlert(null);
      return;
    }

    const runTime = new Date(run.start_time);
    const now = new Date();
    if (runTime < now) return;

    checkRunWeather({
      lat: run.facility.latitude,
      lon: run.facility.longitude,
      runTime: run.start_time,
    })
      .then(({ weather, alert }) => {
        setWeatherData(weather);
        setWeatherAlert(alert);
      })
      .catch((err) => {
        if (__DEV__ && !isBenignWeatherError(err)) {
          console.warn('Error checking run weather:', err);
        }
      });
  }, [run?.id, run?.facility?.latitude, run?.facility?.longitude, run?.start_time, run?.status]);

  return {
    weatherAlert,
    weatherData,
    weatherAlertDismissed,
    setWeatherAlertDismissed,
  };
}
