import { View, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
  import { BlurView } from 'expo-blur';
  import { AnimatedTabIcon } from '../../src/components/AnimatedTabIcon';
  import { lightHaptic } from '../../src/utils/haptics';
  import BackgroundParticles from '../../src/components/BackgroundParticles';
  import { Colors } from '../../src/styles/typography';

export default function TabsLayout() {
  return (
    <View style={styles.wrapper}>
      <LinearGradient

        colors={[
          'rgba(52,199,89,0.06)',
          'transparent',
          'rgba(27,122,66,0.04)',
        ]}
        locations={[0, 0.35, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <Tabs
      sceneContainerStyle={{ backgroundColor: 'transparent' }}
      screenOptions={{
        headerShown: false,
        tabBarBackground: () => (
          <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill} />
        ),
        tabBarStyle: {
          backgroundColor: 'transparent',
          position: 'absolute',
          borderTopColor: 'rgba(255,255,255,0.08)',
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 12,
          paddingTop: 6,
        },
        tabBarActiveTintColor: '#34C759',
        tabBarInactiveTintColor: 'rgba(255,255,255,0.4)',
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        listeners={{ tabPress: () => lightHaptic() }}
        options={{
          title: 'Discover',
          tabBarIcon: ({ color, size, focused }) => (
            <AnimatedTabIcon name="search" size={size} color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: 'Discover tab - Browse facilities and find games',
        }}
      />
      <Tabs.Screen
        name="feed"
        listeners={{ tabPress: () => lightHaptic() }}
        options={{
          title: 'Activity',
          tabBarIcon: ({ color, size, focused }) => (
            <AnimatedTabIcon name="pulse" size={size} color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: 'Activity tab - See what friends are playing',
        }}
      />
      <Tabs.Screen
        name="messages"
        listeners={{ tabPress: () => lightHaptic() }}
        options={{
          title: 'Messages',
          tabBarIcon: ({ color, size, focused }) => (
            <AnimatedTabIcon name="chatbubbles" size={size} color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: 'Messages tab - Chat with other players',
        }}
      />
      <Tabs.Screen
        name="profile"
        listeners={{ tabPress: () => lightHaptic() }}
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size, focused }) => (
            <AnimatedTabIcon name="person" size={size} color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: 'Profile tab - View and edit your profile',
        }}
      />
    </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: Colors.bg },
});
