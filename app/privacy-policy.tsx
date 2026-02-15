import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';

const LAST_UPDATED = 'January 28, 2026';

export default function PrivacyPolicyScreen() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <ScreenHeader title="Privacy Policy" />

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.lastUpdated}>Last Updated: {LAST_UPDATED}</Text>

        <Section title="1. Introduction">
          PullUp ("we," "our," or "us") is committed to protecting your privacy. This Privacy 
          Policy explains how we collect, use, disclose, and safeguard your information when 
          you use our mobile application.
        </Section>

        <Section title="2. Information We Collect">
          <BulletPoint>Account Information: Email address, name, and profile photo when you create an account.</BulletPoint>
          <BulletPoint>Location Data: Your precise location when using GPS check-in features, with your permission.</BulletPoint>
          <BulletPoint>Usage Data: Information about how you interact with the app, including runs joined, facilities visited, and preferences.</BulletPoint>
          <BulletPoint>Device Information: Device type, operating system, and unique device identifiers.</BulletPoint>
          <BulletPoint>Communications: Messages sent through in-app chat features.</BulletPoint>
        </Section>

        <Section title="3. How We Use Your Information">
          <BulletPoint>To provide and maintain the PullUp service.</BulletPoint>
          <BulletPoint>To enable GPS check-in at sports facilities.</BulletPoint>
          <BulletPoint>To connect you with other players and show nearby runs.</BulletPoint>
          <BulletPoint>To send notifications about runs you've joined.</BulletPoint>
          <BulletPoint>To improve our services and develop new features.</BulletPoint>
          <BulletPoint>To ensure safety and prevent fraud.</BulletPoint>
        </Section>

        <Section title="4. Information Sharing">
          We may share your information in the following situations:
          {'\n\n'}
          <BulletPoint>With Other Users: Your name, profile photo, and skill level are visible to other players in runs you join.</BulletPoint>
          <BulletPoint>Service Providers: We use third-party services for hosting, analytics, and notifications.</BulletPoint>
          <BulletPoint>Legal Requirements: When required by law or to protect our rights.</BulletPoint>
          {'\n\n'}
          We do NOT sell your personal information to third parties.
        </Section>

        <Section title="5. Data Security">
          We implement industry-standard security measures including:
          {'\n\n'}
          <BulletPoint>Encryption of data in transit and at rest.</BulletPoint>
          <BulletPoint>Secure token storage on your device.</BulletPoint>
          <BulletPoint>Row-level security policies in our database.</BulletPoint>
          <BulletPoint>Regular security audits and monitoring.</BulletPoint>
        </Section>

        <Section title="6. Your Rights">
          You have the right to:
          {'\n\n'}
          <BulletPoint>Access: Request a copy of your personal data.</BulletPoint>
          <BulletPoint>Correction: Update inaccurate information.</BulletPoint>
          <BulletPoint>Deletion: Request deletion of your account and data.</BulletPoint>
          <BulletPoint>Portability: Export your data in a standard format.</BulletPoint>
          <BulletPoint>Withdraw Consent: Disable location services at any time.</BulletPoint>
        </Section>

        <Section title="7. Data Retention">
          We retain your personal information for as long as your account is active. After 
          account deletion, we may retain certain data for up to 30 days for backup purposes, 
          and anonymized usage data for analytics.
        </Section>

        <Section title="8. Children's Privacy">
          PullUp is not intended for users under 13 years of age. We do not knowingly collect 
          personal information from children under 13. If we discover such data has been 
          collected, we will delete it immediately.
        </Section>

        <Section title="9. Location Data">
          We collect precise location data only when you explicitly enable location services 
          and use features like GPS check-in. You can disable location access at any time 
          through your device settings. The app will still function with limited features.
        </Section>

        <Section title="10. Third-Party Services">
          Our app may contain links to third-party websites or services. We are not responsible 
          for the privacy practices of these external sites. We encourage you to read their 
          privacy policies.
        </Section>

        <Section title="11. Changes to This Policy">
          We may update this Privacy Policy from time to time. We will notify you of any 
          changes by posting the new policy in the app and updating the "Last Updated" date.
        </Section>

        <Section title="12. Contact Us">
          If you have questions about this Privacy Policy or our data practices, please 
          contact us at:
          {'\n\n'}
          Email: privacy@pullup.app{'\n'}
          Address: [Your Business Address]
        </Section>

        <View style={styles.bottomPadding} />
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionContent}>{children}</Text>
    </View>
  );
}

function BulletPoint({ children }: { children: React.ReactNode }) {
  return (
    <Text style={styles.bulletPoint}>• {children}</Text>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1a10',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  lastUpdated: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
    marginTop: 20,
    marginBottom: 24,
    textAlign: 'center',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  sectionContent: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 15,
    lineHeight: 24,
  },
  bulletPoint: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 15,
    lineHeight: 24,
    marginLeft: 8,
  },
  bottomPadding: {
    height: 40,
  },
});
