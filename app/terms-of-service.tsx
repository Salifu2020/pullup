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

export default function TermsOfServiceScreen() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <ScreenHeader title="Terms of Service" />

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.lastUpdated}>Last Updated: {LAST_UPDATED}</Text>

        <Section title="1. Acceptance of Terms">
          By downloading, installing, or using PullUp ("the App"), you agree to be bound by 
          these Terms of Service ("Terms"). If you do not agree to these Terms, do not use 
          the App.
        </Section>

        <Section title="2. Description of Service">
          PullUp is a mobile application that enables users to discover, join, and organize 
          pickup sports games at public facilities. The service includes features such as GPS 
          check-in, player matching, messaging, and game organization tools.
        </Section>

        <Section title="3. User Accounts">
          <BulletPoint>You must be at least 13 years old to use PullUp.</BulletPoint>
          <BulletPoint>You are responsible for maintaining the security of your account.</BulletPoint>
          <BulletPoint>You must provide accurate and complete information when creating an account.</BulletPoint>
          <BulletPoint>You may not use another person's account without permission.</BulletPoint>
          <BulletPoint>You are responsible for all activities that occur under your account.</BulletPoint>
        </Section>

        <Section title="4. User Conduct">
          You agree NOT to:
          {'\n\n'}
          <BulletPoint>Harass, abuse, or threaten other users.</BulletPoint>
          <BulletPoint>Post false, misleading, or fraudulent content.</BulletPoint>
          <BulletPoint>Impersonate any person or entity.</BulletPoint>
          <BulletPoint>Use the App for any illegal purpose.</BulletPoint>
          <BulletPoint>Interfere with or disrupt the App's functionality.</BulletPoint>
          <BulletPoint>Attempt to gain unauthorized access to our systems.</BulletPoint>
          <BulletPoint>Collect user information without consent.</BulletPoint>
          <BulletPoint>Spam or send unsolicited messages to users.</BulletPoint>
        </Section>

        <Section title="5. Community Guidelines">
          All users must adhere to our Community Guidelines, which include:
          {'\n\n'}
          <BulletPoint>Treating all players with respect.</BulletPoint>
          <BulletPoint>Honoring commitments to join runs.</BulletPoint>
          <BulletPoint>Playing fairly and maintaining good sportsmanship.</BulletPoint>
          <BulletPoint>Reporting safety concerns or violations.</BulletPoint>
          {'\n\n'}
          Violation of Community Guidelines may result in account suspension or termination.
        </Section>

        <Section title="6. Physical Activity Disclaimer">
          IMPORTANT: PullUp facilitates connections between players for sports activities. 
          By using the App:
          {'\n\n'}
          <BulletPoint>You acknowledge that physical activities carry inherent risks of injury.</BulletPoint>
          <BulletPoint>You confirm you are physically capable of participating in sports activities.</BulletPoint>
          <BulletPoint>You assume all risks associated with participating in games.</BulletPoint>
          <BulletPoint>You agree to consult a physician before engaging in strenuous activity if needed.</BulletPoint>
          {'\n\n'}
          PullUp is NOT liable for any injuries, accidents, or damages that occur during games.
        </Section>

        <Section title="7. Facility Usage">
          <BulletPoint>PullUp does not own, operate, or control any sports facilities.</BulletPoint>
          <BulletPoint>Users must comply with all facility rules and regulations.</BulletPoint>
          <BulletPoint>Users must respect public property and other facility users.</BulletPoint>
          <BulletPoint>PullUp is not responsible for facility conditions or availability.</BulletPoint>
        </Section>

        <Section title="8. Content and Intellectual Property">
          <BulletPoint>You retain ownership of content you post (photos, messages, etc.).</BulletPoint>
          <BulletPoint>By posting content, you grant PullUp a license to use it for operating the service.</BulletPoint>
          <BulletPoint>You may not use PullUp's trademarks, logos, or branding without permission.</BulletPoint>
          <BulletPoint>The App and its original content are protected by copyright.</BulletPoint>
        </Section>

        <Section title="9. Privacy">
          Your use of PullUp is also governed by our Privacy Policy, which describes how we 
          collect, use, and protect your information. By using the App, you consent to our 
          data practices as described in the Privacy Policy.
        </Section>

        <Section title="10. Termination">
          We may suspend or terminate your account at any time for:
          {'\n\n'}
          <BulletPoint>Violation of these Terms or Community Guidelines.</BulletPoint>
          <BulletPoint>Fraudulent or illegal activity.</BulletPoint>
          <BulletPoint>Behavior that harms other users or the community.</BulletPoint>
          <BulletPoint>Extended periods of inactivity.</BulletPoint>
          {'\n\n'}
          You may delete your account at any time through the App settings.
        </Section>

        <Section title="11. Disclaimers">
          THE APP IS PROVIDED "AS IS" WITHOUT WARRANTIES OF ANY KIND. WE DO NOT GUARANTEE:
          {'\n\n'}
          <BulletPoint>The App will be error-free or uninterrupted.</BulletPoint>
          <BulletPoint>The accuracy of information provided by users.</BulletPoint>
          <BulletPoint>The behavior or reliability of other users.</BulletPoint>
          <BulletPoint>That runs or games will occur as scheduled.</BulletPoint>
        </Section>

        <Section title="12. Limitation of Liability">
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, PULLUP SHALL NOT BE LIABLE FOR ANY 
          INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING BUT 
          NOT LIMITED TO PERSONAL INJURY, PROPERTY DAMAGE, OR LOSS OF DATA.
        </Section>

        <Section title="13. Indemnification">
          You agree to indemnify and hold PullUp harmless from any claims, damages, or 
          expenses arising from your use of the App, violation of these Terms, or infringement 
          of any third-party rights.
        </Section>

        <Section title="14. Changes to Terms">
          We reserve the right to modify these Terms at any time. We will notify users of 
          material changes through the App. Continued use of the App after changes constitutes 
          acceptance of the new Terms.
        </Section>

        <Section title="15. Governing Law">
          These Terms shall be governed by and construed in accordance with the laws of 
          [Your State/Country], without regard to conflict of law principles.
        </Section>

        <Section title="16. Contact Information">
          For questions about these Terms, please contact us at:
          {'\n\n'}
          Email: legal@pullup.app{'\n'}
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
