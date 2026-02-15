import { Tabs } from 'expo-router';
import { AnimatedTabIcon } from '../../src/components/AnimatedTabIcon';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#0a1a10',
          borderTopColor: 'rgba(255,255,255,0.08)',
          borderTopWidth: 1,
          height: 80,
          paddingBottom: 24,
          paddingTop: 8,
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
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size, focused }) => (
            <AnimatedTabIcon name="person" size={size} color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: 'Profile tab - View and edit your profile',
        }}
      />
    </Tabs>
  );
}
