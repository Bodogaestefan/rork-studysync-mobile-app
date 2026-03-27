import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { getDatabase } from '@/utils/database';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { Calendar as CalendarIcon, MapPin, Users } from 'lucide-react-native';
import { StudySession } from '@/types';
import { format, isToday, isTomorrow, isThisWeek } from 'date-fns';

interface SessionWithDetails extends StudySession {
  groupTitle: string;
  courseCode: string;
  rsvpCount: number;
}

export default function CalendarScreen() {
  const { data: sessions = [] } = useQuery({
    queryKey: ['upcoming-sessions'],
    queryFn: async (): Promise<SessionWithDetails[]> => {
      const db = getDatabase();
      
      const query = `
        SELECT 
          ss.*,
          sg.title as groupTitle,
          c.code as courseCode,
          COUNT(r.id) as rsvpCount
        FROM study_sessions ss
        LEFT JOIN study_groups sg ON ss.groupId = sg.id
        LEFT JOIN courses c ON sg.courseId = c.id
        LEFT JOIN rsvps r ON ss.id = r.sessionId AND r.status = 'Accepted'
        WHERE ss.startAt > datetime('now')
        GROUP BY ss.id
        ORDER BY ss.startAt ASC
        LIMIT 50
      `;

      const results = await db.getAllAsync<any>(query);
      
      return results.map(row => ({
        id: row.id,
        groupId: row.groupId,
        topic: row.topic,
        startAt: row.startAt,
        endAt: row.endAt,
        locationType: row.locationType,
        locationValue: row.locationValue,
        capacity: row.capacity,
        createdBy: row.createdBy,
        notes: row.notes,
        updatedAt: row.updatedAt,
        groupTitle: row.groupTitle,
        courseCode: row.courseCode,
        rsvpCount: row.rsvpCount,
      }));
    },
  });

  function getDateLabel(dateString: string): string {
    const date = new Date(dateString);
    if (isToday(date)) return 'Today';
    if (isTomorrow(date)) return 'Tomorrow';
    if (isThisWeek(date, { weekStartsOn: 0 })) return format(date, 'EEEE');
    return format(date, 'MMM d, yyyy');
  }

  function renderSession(session: SessionWithDetails) {
    const startDate = new Date(session.startAt);
    const endDate = new Date(session.endAt);

    return (
      <View key={session.id} style={styles.sessionCard}>
        <View style={styles.sessionHeader}>
          <View style={styles.timeColumn}>
            <Text style={styles.timeText}>
              {format(startDate, 'h:mm a')}
            </Text>
            <Text style={styles.timeSubtext}>
              {format(endDate, 'h:mm a')}
            </Text>
          </View>

          <View style={styles.sessionContent}>
            <View style={styles.courseTag}>
              <Text style={styles.courseTagText}>{session.courseCode}</Text>
            </View>
            <Text style={styles.sessionTitle}>{session.topic}</Text>
            <Text style={styles.groupName}>{session.groupTitle}</Text>

            <View style={styles.sessionMeta}>
              <View style={styles.metaItem}>
                <MapPin size={14} color={Colors.textSecondary} />
                <Text style={styles.metaText}>
                  {session.locationType === 'InPerson' ? session.locationValue : 'Online'}
                </Text>
              </View>
              <View style={styles.metaItem}>
                <Users size={14} color={Colors.textSecondary} />
                <Text style={styles.metaText}>
                  {session.rsvpCount}/{session.capacity}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    );
  }

  const sessionsByDate = sessions.reduce((acc, session) => {
    const dateLabel = getDateLabel(session.startAt);
    if (!acc[dateLabel]) {
      acc[dateLabel] = [];
    }
    acc[dateLabel].push(session);
    return acc;
  }, {} as Record<string, SessionWithDetails[]>);

  const sections = Object.entries(sessionsByDate).map(([date, sessions]) => ({
    title: date,
    data: sessions,
  }));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>This Week</Text>
          <Text style={styles.headerSubtitle}>
            {sessions.length} upcoming session{sessions.length !== 1 ? 's' : ''}
          </Text>
        </View>

        {sections.length === 0 ? (
          <View style={styles.emptyState}>
            <CalendarIcon size={64} color={Colors.textTertiary} />
            <Text style={styles.emptyTitle}>No upcoming sessions</Text>
            <Text style={styles.emptyText}>
              Join a study group to see upcoming sessions
            </Text>
          </View>
        ) : (
          <FlatList
            data={sections}
            keyExtractor={item => item.title}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <View style={styles.dateSection}>
                <Text style={styles.dateHeader}>{item.title}</Text>
                {item.data.map(session => renderSession(session))}
              </View>
            )}
          />
        )}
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
  header: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTitle: {
    ...Typography.h2,
    color: Colors.text,
    marginBottom: 4,
  },
  headerSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  listContent: {
    padding: Spacing.lg,
  },
  dateSection: {
    marginBottom: Spacing.lg,
  },
  dateHeader: {
    ...Typography.h4,
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  sessionCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sessionHeader: {
    flexDirection: 'row',
  },
  timeColumn: {
    width: 80,
    marginRight: Spacing.md,
  },
  timeText: {
    ...Typography.bodySmall,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  timeSubtext: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  sessionContent: {
    flex: 1,
  },
  courseTag: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xs,
  },
  courseTagText: {
    ...Typography.caption,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  sessionTitle: {
    ...Typography.h4,
    color: Colors.text,
    marginBottom: 4,
  },
  groupName: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  sessionMeta: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  emptyTitle: {
    ...Typography.h3,
    color: Colors.text,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  emptyText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
