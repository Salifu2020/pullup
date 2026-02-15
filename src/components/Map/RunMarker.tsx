import React from 'react';
import { Marker, Callout } from 'react-native-maps';
import { Run } from '../../types';
import RunCard from '../RunCard';

interface RunMarkerProps {
  run: Run;
  onPress?: () => void;
}

export default function RunMarker({ run, onPress }: RunMarkerProps) {
  if (!run.facility) return null;

  const coordinate = {
    latitude: run.facility.latitude,
    longitude: run.facility.longitude,
  };

  const playerCount = run.participants?.length || 0;
  const isFull = playerCount >= run.max_players;

  return (
    <Marker
      coordinate={coordinate}
      title={run.facility.name}
      description={`${run.format} - ${playerCount}/${run.max_players} players`}
      pinColor={isFull ? 'red' : '#34C759'}
    >
      <Callout onPress={onPress}>
        <RunCard run={run} />
      </Callout>
    </Marker>
  );
}
