import React, { useEffect } from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Fonts } from '../styles/typography';
import { mediumHaptic } from '../utils/haptics';

interface PullUpButtonProps {
  onPress: () => void;
}

export default function PullUpButton({ onPress }: PullUpButtonProps) {
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withRepeat(
      withSequence(
        withTiming(1.04, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.shadow, animatedStyle]}>
      <TouchableOpacity
        style={styles.button}
        onPress={() => {
          mediumHaptic();
          onPress();
        }}
        accessibilityLabel="Create new run"
        accessibilityRole="button"
        activeOpacity={0.8}
      >
        <View style={styles.content}>
          <Ionicons name="add-circle" size={32} color="#fff" />
          <Text style={styles.text}>PullUp</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    elevation: 16,
  },
  button: {
    backgroundColor: Colors.accent,
    borderRadius: 30,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)', // Add a subtle glass border
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#fff',
    fontSize: FontSize.pageTitle,
    fontFamily: Fonts.bold,
    fontWeight: '700',
    marginLeft: 8,
  },
});
