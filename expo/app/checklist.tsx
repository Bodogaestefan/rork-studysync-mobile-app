import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { CheckCircle2 } from 'lucide-react-native';

interface ChecklistItem {
  title: string;
  items: string[];
}

const checklistData: ChecklistItem[] = [
  {
    title: 'Core Concept & Value',
    items: [
      'Students can discover study groups tied to their courses',
      'Schedule and join study sessions with RSVP tracking',
      'Simple, feasible semester project scope',
      'Two user roles: Student and Moderator',
    ],
  },
  {
    title: 'Data Entities (SQLite)',
    items: [
      'User: id, fullName, email, role, photoUrl, createdAt, updatedAt, authProvider',
      'Course: id, code, title, term, ownerOrg, createdAt, updatedAt',
      'StudyGroup: id, courseId, title, description, createdBy, isPublic, capacity, locationHint, status, timestamps',
      'StudySession: id, groupId, topic, startAt, endAt, locationType, locationValue, capacity, createdBy, notes',
      'GroupMembership: id, groupId, userId, membershipRole, joinedAt, isActive',
      'RSVP: id, sessionId, userId, status, updatedAt, source',
      'Message: id, groupId, authorId, text, sentAt, isFlagged',
      'PendingOperation: id, type, entityId, payloadJson, status, retryCount, lastError',
    ],
  },
  {
    title: 'Student Features (2+)',
    items: [
      'Create study groups for courses',
      'Propose and create study sessions',
      'RSVP to sessions (Accepted/Maybe/Declined)',
      'Rate sessions after completion',
      'Flag inappropriate content',
      'Send messages in group chats',
    ],
  },
  {
    title: 'Moderator Features (2+)',
    items: [
      'Approve and lock official groups',
      'Remove inappropriate content',
      'Override session capacity',
      'Export attendance CSV',
      'Moderate group discussions',
    ],
  },
  {
    title: 'Authentication',
    items: [
      'Email/password login with validation',
      'Google, Apple, Anonymous provider support',
      'Secure token storage (Keychain/Keystore)',
      'Biometric login (Face ID/Fingerprint)',
      'Real-time field validation',
      'Clear error messages and loading states',
    ],
  },
  {
    title: 'Navigation & UX',
    items: [
      'Auth stack: Login → Signup → Onboarding',
      'Tab navigation: Home, Calendar, Messages, Profile',
      'Course selection during onboarding',
      'Deep linking between screens',
      'Consistent design system (colors, typography, spacing)',
      'Accessible UI with good contrast and touch targets',
    ],
  },
  {
    title: 'Offline-First Architecture',
    items: [
      'Local SQLite database for all entities',
      'Browse cached groups and sessions while offline',
      'Queue operations in PendingOperation table',
      'Network status banner for offline mode',
      'Actions queued: create group/session, RSVP, send messages',
      'Data persists across app restarts',
    ],
  },
  {
    title: 'Sync Strategy',
    items: [
      'Process pending operations FIFO on reconnect',
      'Retry failed operations with exponential backoff',
      'Last write wins for simple fields',
      'Deterministic conflict resolution for RSVP',
      'Refresh from server after sync',
      'Handle capacity conflicts gracefully',
    ],
  },
  {
    title: 'Additional Features',
    items: [
      'Search and filter groups by course',
      'Calendar view of upcoming sessions',
      'Group chat with message bubbles',
      'Demo seed data for testing',
      'Reset demo data option',
      'Role badges (Student/Moderator)',
      'Project checklist documentation',
    ],
  },
];

export default function ChecklistScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Project Checklist', headerShown: true }} />
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <Text style={styles.title}>StudySync Project Checklist</Text>
            <Text style={styles.subtitle}>
              Comprehensive feature list for semester project evaluation
            </Text>
          </View>

          {checklistData.map((section, index) => (
            <View key={index} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              {section.items.map((item, itemIndex) => (
                <View key={itemIndex} style={styles.checklistItem}>
                  <CheckCircle2 size={20} color={Colors.success} style={styles.checkIcon} />
                  <Text style={styles.itemText}>{item}</Text>
                </View>
              ))}
            </View>
          ))}

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              All requirements implemented with clean architecture, offline-first design, and role-based access control.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  header: {
    marginBottom: Spacing.xl,
  },
  title: {
    ...Typography.h2,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  section: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  checklistItem: {
    flexDirection: 'row',
    marginBottom: Spacing.md,
    alignItems: 'flex-start',
  },
  checkIcon: {
    marginRight: Spacing.sm,
    marginTop: 2,
  },
  itemText: {
    ...Typography.body,
    color: Colors.text,
    flex: 1,
  },
  footer: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginTop: Spacing.lg,
  },
  footerText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
