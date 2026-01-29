import React from 'react';
import MapView, { Region, PROVIDER_DEFAULT } from 'react-native-maps';
import { StyleSheet, View, Platform } from 'react-native';
import { Run } from '../../types';
import RunMarker from './RunMarker';

interface MapViewComponentProps {
  initialRegion?: Region;
  runs: Run[];
  onRunPress?: (run: Run) => void;
  showUserLocation?: boolean;
}

export default function MapViewComponent({
  initialRegion,
  runs,
  onRunPress,
  showUserLocation = true,
}: MapViewComponentProps) {
  return (
    <View style={styles.container}>
      <MapView
        provider={Platform.OS === 'ios' ? PROVIDER_DEFAULT : undefined}
        style={styles.map}
        initialRegion={initialRegion}
        showsUserLocation={showUserLocation}
        showsMyLocationButton={true}
        showsCompass={true}
        mapType="standard"
      >
        {runs.map((run) => (
          <RunMarker
            key={run.id}
            run={run}
            onPress={() => onRunPress?.(run)}
          />
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    width: '100%',
    height: '100%',
  },
});
