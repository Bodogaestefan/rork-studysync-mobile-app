import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { getDatabase } from '@/utils/database';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '@/constants/theme';
import {
  Users,
  BookOpen,
  MessageCircle,
  TrendingUp,
  Shield,
  GraduationCap,
  Archive,
} from 'lucide-react-native';
import { UserRole, GroupStatus } from '@/types';

interface Statistics {
  totalUsers: number;
  totalStudents: number;
  totalModerators: number;
  totalGroups: number;
  activeGroups: number;
  archivedGroups: number;
  totalMessages: number;
  totalCourses: number;
  groupsByCourse: { courseCode: string; courseTitle: string; groupCount: number }[];
  recentActivity: { type: string; description: string; timestamp: string }[];
}

export default function StatisticsScreen() {
  const { user } = useAuth();

  const { data: stats, isLoading } = useQuery({
    queryKey: ['statistics'],
    queryFn: async (): Promise<Statistics> => {
      const db = getDatabase();

      const usersResult = await db.getFirstAsync<any>(
        'SELECT COUNT(*) as totalUsers, SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) as totalStudents, SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) as totalModerators FROM users',
        [UserRole.Student, UserRole.Moderator]
      );

      const groupsResult = await db.getFirstAsync<any>(
        'SELECT COUNT(*) as totalGroups, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as activeGroups, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as archivedGroups FROM study_groups',
        [GroupStatus.Active, GroupStatus.Archived]
      );

      const messagesResult = await db.getFirstAsync<any>(
        'SELECT COUNT(*) as totalMessages FROM messages'
      );

      const coursesResult = await db.getFirstAsync<any>(
        'SELECT COUNT(*) as totalCourses FROM courses'
      );

      const groupsByCourseResults = await db.getAllAsync<any>(
        `SELECT c.code as courseCode, c.title as courseTitle, COUNT(sg.id) as groupCount 
         FROM courses c 
         LEFT JOIN study_groups sg ON c.id = sg.courseId AND sg.status = ?
         GROUP BY c.id 
         ORDER BY groupCount DESC 
         LIMIT 10`,
        [GroupStatus.Active]
      );

      const recentGroups = await db.getAllAsync<any>(
        `SELECT sg.title, sg.createdAt, u.fullName as creatorName 
         FROM study_groups sg 
         JOIN users u ON sg.createdBy = u.id 
         ORDER BY sg.createdAt DESC 
         LIMIT 5`
      );

      const recentMessages = await db.getAllAsync<any>(
        `SELECT m.text, m.sentAt, u.fullName as authorName, sg.title as groupTitle
         FROM messages m
         JOIN users u ON m.authorId = u.id
         JOIN study_groups sg ON m.groupId = sg.id
         ORDER BY m.sentAt DESC
         LIMIT 5`
      );

      const recentActivity = [
        ...recentGroups.map((g) => ({
          type: 'group_created',
          description: `${g.creatorName} created "${g.title}"`,
          timestamp: g.createdAt,
        })),
        ...recentMessages.map((m) => ({
          type: 'message_sent',
          description: `${m.authorName} sent message in "${m.groupTitle}"`,
          timestamp: m.sentAt,
        })),
      ]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 10);

      return {
        totalUsers: usersResult?.totalUsers || 0,
        totalStudents: usersResult?.totalStudents || 0,
        totalModerators: usersResult?.totalModerators || 0,
        totalGroups: groupsResult?.totalGroups || 0,
        activeGroups: groupsResult?.activeGroups || 0,
        archivedGroups: groupsResult?.archivedGroups || 0,
        totalMessages: messagesResult?.totalMessages || 0,
        totalCourses: coursesResult?.totalCourses || 0,
        groupsByCourse: groupsByCourseResults.map((row) => ({
          courseCode: row.courseCode,
          courseTitle: row.courseTitle,
          groupCount: row.groupCount,
        })),
        recentActivity,
      };
    },
    enabled: user?.role === UserRole.Moderator,
  });

  if (user?.role !== UserRole.Moderator) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Stack.Screen
          options={{
            title: 'Statistics',
            headerShown: true,
          }}
        />
        <View style={styles.errorContainer}>
          <Shield size={48} color={Colors.error} />
          <Text style={styles.errorTitle}>Access Denied</Text>
          <Text style={styles.errorText}>Only moderators can view statistics</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Stack.Screen
          options={{
            title: 'Statistics',
            headerShown: true,
          }}
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!stats) {
    return null;
  }

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <Stack.Screen
        options={{
          title: 'Statistics',
          headerShown: true,
        }}
      />

      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Shield size={32} color={Colors.primary} />
          <Text style={styles.headerTitle}>Admin Dashboard</Text>
          <Text style={styles.headerSubtitle}>Platform Overview</Text>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: Colors.primaryLight }]}>
              <Users size={24} color={Colors.primary} />
            </View>
            <Text style={styles.statValue}>{stats.totalUsers}</Text>
            <Text style={styles.statLabel}>Total Users</Text>
            <View style={styles.statBreakdown}>
              <View style={styles.breakdownItem}>
                <GraduationCap size={14} color={Colors.textSecondary} />
                <Text style={styles.breakdownText}>{stats.totalStudents} Students</Text>
              </View>
              <View style={styles.breakdownItem}>
                <Shield size={14} color={Colors.textSecondary} />
                <Text style={styles.breakdownText}>{stats.totalModerators} Moderators</Text>
              </View>
            </View>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: Colors.successLight }]}>
              <BookOpen size={24} color={Colors.success} />
            </View>
            <Text style={styles.statValue}>{stats.totalGroups}</Text>
            <Text style={styles.statLabel}>Study Groups</Text>
            <View style={styles.statBreakdown}>
              <View style={styles.breakdownItem}>
                <TrendingUp size={14} color={Colors.textSecondary} />
                <Text style={styles.breakdownText}>{stats.activeGroups} Active</Text>
              </View>
              <View style={styles.breakdownItem}>
                <Archive size={14} color={Colors.textSecondary} />
                <Text style={styles.breakdownText}>{stats.archivedGroups} Archived</Text>
              </View>
            </View>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: Colors.warningLight }]}>
              <MessageCircle size={24} color={Colors.warning} />
            </View>
            <Text style={styles.statValue}>{stats.totalMessages}</Text>
            <Text style={styles.statLabel}>Messages Sent</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: Colors.accentLight }]}>
              <BookOpen size={24} color={Colors.accent} />
            </View>
            <Text style={styles.statValue}>{stats.totalCourses}</Text>
            <Text style={styles.statLabel}>Courses</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Groups by Course</Text>
          {stats.groupsByCourse.length === 0 ? (
            <View style={styles.emptyState}>
              <BookOpen size={32} color={Colors.textTertiary} />
              <Text style={styles.emptyText}>No groups created yet</Text>
            </View>
          ) : (
            stats.groupsByCourse.map((course, index) => (
              <View key={index} style={styles.courseRow}>
                <View style={styles.courseInfo}>
                  <Text style={styles.courseCode}>{course.courseCode}</Text>
                  <Text style={styles.courseTitle}>{course.courseTitle}</Text>
                </View>
                <View style={styles.courseBadge}>
                  <Text style={styles.courseBadgeText}>{course.groupCount}</Text>
                </View>
              </View>
            ))
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          {stats.recentActivity.length === 0 ? (
            <View style={styles.emptyState}>
              <TrendingUp size={32} color={Colors.textTertiary} />
              <Text style={styles.emptyText}>No recent activity</Text>
            </View>
          ) : (
            stats.recentActivity.map((activity, index) => (
              <View key={index} style={styles.activityRow}>
                <View
                  style={[
                    styles.activityIcon,
                    activity.type === 'group_created'
                      ? { backgroundColor: Colors.successLight }
                      : { backgroundColor: Colors.primaryLight },
                  ]}
                >
                  {activity.type === 'group_created' ? (
                    <BookOpen size={16} color={Colors.success} />
                  ) : (
                    <MessageCircle size={16} color={Colors.primary} />
                  )}
                </View>
                <View style={styles.activityInfo}>
                  <Text style={styles.activityDescription}>{activity.description}</Text>
                  <Text style={styles.activityTimestamp}>
                    {formatTimestamp(activity.timestamp)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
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
    padding: Spacing.lg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  errorTitle: {
    ...Typography.h3,
    color: Colors.text,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  errorText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  headerTitle: {
    ...Typography.h2,
    color: Colors.text,
    marginTop: Spacing.md,
  },
  headerSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.sm,
  },
  statIcon: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  statValue: {
    ...Typography.h1,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  statLabel: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  statBreakdown: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.xs,
  },
  breakdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  breakdownText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  section: {
    marginTop: Spacing.lg,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sectionTitle: {
    ...Typography.h4,
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  emptyText: {
    ...Typography.body,
    color: Colors.textTertiary,
    marginTop: Spacing.sm,
  },
  courseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  courseInfo: {
    flex: 1,
  },
  courseCode: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.primary,
    marginBottom: 2,
  },
  courseTitle: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
  },
  courseBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
  },
  courseBadgeText: {
    ...Typography.bodySmall,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  activityRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  activityIcon: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  activityInfo: {
    flex: 1,
  },
  activityDescription: {
    ...Typography.bodySmall,
    color: Colors.text,
    marginBottom: 2,
  },
  activityTimestamp: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
});
