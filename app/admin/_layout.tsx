import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { AdminModeBanner } from '../../src/components/AdminModeBanner';
import { AdminNavBar } from '../../src/components/admin/AdminNavBar';
import { AdminColors } from '../../src/styles/adminTheme';

/**
 * All staff routes share an amber admin strip + exit to main tabs.
 */
export default function AdminLayout() {
  return (
    <View style={styles.root}>
      <AdminModeBanner />
      <View style={styles.stackWrap}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: AdminColors.bg },
          }}
        />
      </View>
      <AdminNavBar />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AdminColors.bg,
  },
  stackWrap: {
    flex: 1,
  },
});
