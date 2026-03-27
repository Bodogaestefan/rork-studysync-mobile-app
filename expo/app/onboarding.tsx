import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '@/constants/theme';
import { ChevronRight, Check, BookOpen } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { getDatabase } from '@/utils/database';
import { Course } from '@/types';
import { generateUUID } from '@/utils/uuid';

export default function OnboardingScreen() {
  const [step, setStep] = useState(1);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const { user } = useAuth();
  const router = useRouter();

  const { data: courses = [] } = useQuery({
    queryKey: ['courses'],
    queryFn: async () => {
      const db = getDatabase();
      return await db.getAllAsync<Course>('SELECT * FROM courses ORDER BY code');
    },
  });

  const filteredCourses = courses.filter(course =>
    course.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
    course.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  function toggleCourse(courseId: string) {
    setSelectedCourses(prev =>
      prev.includes(courseId)
        ? prev.filter(id => id !== courseId)
        : [...prev, courseId]
    );
  }

  async function handleFinish() {
    if (selectedCourses.length > 0 && user) {
      const db = getDatabase();
      const now = new Date().toISOString();
      
      for (const courseId of selectedCourses) {
        await db.runAsync(
          'INSERT OR IGNORE INTO user_courses (id, userId, courseId, addedAt) VALUES (?, ?, ?, ?)',
          [generateUUID(), user.id, courseId, now]
        );
      }
    }

    router.replace('/(tabs)/home');
  }

  if (step === 1) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.container}>
          <View style={styles.content}>
            <View style={styles.iconContainer}>
              <BookOpen size={48} color={Colors.primary} />
            </View>
            <Text style={styles.title}>Choose Your Courses</Text>
            <Text style={styles.description}>
              Select the courses you&apos;re taking this semester to find relevant study groups
            </Text>
          </View>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => setStep(2)}
          >
            <Text style={styles.primaryButtonText}>Get Started</Text>
            <ChevronRight size={20} color={Colors.white} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Select Your Courses</Text>
          <Text style={styles.headerSubtitle}>
            {selectedCourses.length} course{selectedCourses.length !== 1 ? 's' : ''} selected
          </Text>
        </View>

        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search courses..."
            placeholderTextColor={Colors.textTertiary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        <FlatList
          data={filteredCourses}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isSelected = selectedCourses.includes(item.id);
            return (
              <TouchableOpacity
                style={[styles.courseCard, isSelected && styles.courseCardSelected]}
                onPress={() => toggleCourse(item.id)}
              >
                <View style={styles.courseInfo}>
                  <Text style={styles.courseCode}>{item.code}</Text>
                  <Text style={styles.courseTitle}>{item.title}</Text>
                  <Text style={styles.courseTerm}>{item.term} • {item.ownerOrg}</Text>
                </View>
                {isSelected && (
                  <View style={styles.checkIcon}>
                    <Check size={20} color={Colors.white} />
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.skipButton}
            onPress={handleFinish}
          >
            <Text style={styles.skipButtonText}>Skip for now</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.continueButton, selectedCourses.length === 0 && styles.buttonDisabled]}
            onPress={handleFinish}
            disabled={selectedCourses.length === 0}
          >
            <Text style={styles.continueButtonText}>Continue</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  title: {
    ...Typography.h1,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  description: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    height: 56,
    borderRadius: BorderRadius.lg,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
    ...Shadows.sm,
  },
  primaryButtonText: {
    ...Typography.button,
    color: Colors.white,
    marginRight: Spacing.sm,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  headerTitle: {
    ...Typography.h2,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  headerSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  searchInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    height: 48,
    ...Typography.body,
    color: Colors.text,
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  courseCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  courseCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  courseInfo: {
    flex: 1,
  },
  courseCode: {
    ...Typography.h4,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  courseTitle: {
    ...Typography.body,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  courseTerm: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  checkIcon: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: Spacing.md,
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  skipButton: {
    flex: 1,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  skipButtonText: {
    ...Typography.button,
    color: Colors.text,
  },
  continueButton: {
    flex: 2,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.primary,
    ...Shadows.sm,
  },
  continueButtonText: {
    ...Typography.button,
    color: Colors.white,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
