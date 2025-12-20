import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { getDatabase } from '@/utils/database';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '@/constants/theme';
import { Search, Plus, Users, MapPin, Clock } from 'lucide-react-native';
import { StudyGroup } from '@/types';
import { format } from 'date-fns';
import { seedDemoData } from '@/utils/seed';

interface GroupWithDetails extends StudyGroup {
  courseCode: string;
  courseTitle: string;
  nextSessionDate: string | null;
  memberCount: number;
  isMember: boolean;
}

export default function HomeScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'my' | 'nearby'>('all');
  const { user } = useAuth();
  const router = useRouter();

  const { data: hasData = false } = useQuery({
    // eslint-disable-next-line @tanstack/query/exhaustive-deps
    queryKey: ['hasData', user?.id],
    queryFn: async () => {
      const db = getDatabase();
      const groups = await db.getAllAsync('SELECT * FROM study_groups LIMIT 1');
      
      if (groups.length === 0 && user) {
        await seedDemoData(user.id);
        return true;
      }
      return groups.length > 0;
    },
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['groups', filterTab, searchQuery, user?.id],
    queryFn: async (): Promise<GroupWithDetails[]> => {
      const db = getDatabase();
      
      let query = `
        SELECT 
          sg.*,
          c.code as courseCode,
          c.title as courseTitle,
          MIN(ss.startAt) as nextSessionDate,
          COUNT(DISTINCT gm.userId) as memberCount,
          COUNT(DISTINCT CASE WHEN gm.userId = ? THEN 1 END) > 0 as isMember
        FROM study_groups sg
        LEFT JOIN courses c ON sg.courseId = c.id
        LEFT JOIN study_sessions ss ON sg.id = ss.groupId AND ss.startAt > datetime('now')
        LEFT JOIN group_memberships gm ON sg.id = gm.groupId AND gm.isActive = 1
        WHERE sg.status = 'Active'
      `;

      if (filterTab === 'my') {
        query += ` AND gm.userId = ?`;
      }

      if (searchQuery) {
        query += ` AND (c.code LIKE ? OR c.title LIKE ? OR sg.title LIKE ?)`;
      }

      query += ` GROUP BY sg.id ORDER BY sg.createdAt DESC`;

      const params: any[] = [user?.id || ''];
      
      if (filterTab === 'my') {
        params.push(user?.id || '');
      }
      
      if (searchQuery) {
        const searchPattern = `%${searchQuery}%`;
        params.push(searchPattern, searchPattern, searchPattern);
      }

      const results = await db.getAllAsync<any>(query, params);
      
      return results.map(row => ({
        id: row.id,
        courseId: row.courseId,
        title: row.title,
        description: row.description,
        createdBy: row.createdBy,
        isPublic: row.isPublic === 1,
        capacity: row.capacity,
        locationHint: row.locationHint,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        status: row.status,
        courseCode: row.courseCode,
        courseTitle: row.courseTitle,
        nextSessionDate: row.nextSessionDate,
        memberCount: row.memberCount,
        isMember: row.isMember === 1,
      }));
    },
    enabled: hasData,
  });

  const filteredGroups = groups;

  function renderGroupCard(group: GroupWithDetails) {
    return (
      <TouchableOpacity
        key={group.id}
        style={styles.groupCard}
        onPress={() => router.push(`/group/${group.id}` as any)}
      >
        <View style={styles.groupHeader}>
          <View style={styles.courseTag}>
            <Text style={styles.courseTagText}>{group.courseCode}</Text>
          </View>
          {group.isMember && (
            <View style={styles.memberBadge}>
              <Text style={styles.memberBadgeText}>Member</Text>
            </View>
          )}
        </View>

        <Text style={styles.groupTitle}>{group.title}</Text>
        <Text style={styles.groupDescription} numberOfLines={2}>
          {group.description}
        </Text>

        <View style={styles.groupMeta}>
          <View style={styles.metaItem}>
            <Users size={16} color={Colors.textSecondary} />
            <Text style={styles.metaText}>
              {group.memberCount}/{group.capacity}
            </Text>
          </View>

          {group.locationHint && (
            <View style={styles.metaItem}>
              <MapPin size={16} color={Colors.textSecondary} />
              <Text style={styles.metaText}>{group.locationHint}</Text>
            </View>
          )}

          {group.nextSessionDate && (
            <View style={styles.metaItem}>
              <Clock size={16} color={Colors.textSecondary} />
              <Text style={styles.metaText}>
                {format(new Date(group.nextSessionDate), 'MMM d, h:mm a')}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>StudySync</Text>
        </View>

        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <Search size={20} color={Colors.textTertiary} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search courses, topics..."
              placeholderTextColor={Colors.textTertiary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterTabs}
          contentContainerStyle={styles.filterTabsContent}
        >
          <TouchableOpacity
            style={[styles.filterTab, filterTab === 'all' && styles.filterTabActive]}
            onPress={() => setFilterTab('all')}
          >
            <Text style={[styles.filterTabText, filterTab === 'all' && styles.filterTabTextActive]}>
              All Groups
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterTab, filterTab === 'my' && styles.filterTabActive]}
            onPress={() => setFilterTab('my')}
          >
            <Text style={[styles.filterTabText, filterTab === 'my' && styles.filterTabTextActive]}>
              My Groups
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterTab, filterTab === 'nearby' && styles.filterTabActive]}
            onPress={() => setFilterTab('nearby')}
          >
            <Text style={[styles.filterTabText, filterTab === 'nearby' && styles.filterTabTextActive]}>
              Nearby
            </Text>
          </TouchableOpacity>
        </ScrollView>

        <FlatList
          data={filteredGroups}
          keyExtractor={item => item.id}
          renderItem={({ item }) => renderGroupCard(item)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Users size={64} color={Colors.textTertiary} />
              <Text style={styles.emptyTitle}>No study groups yet</Text>
              <Text style={styles.emptyText}>
                Be the first to create a study group for your course
              </Text>
            </View>
          }
        />

        <TouchableOpacity
          style={styles.fab}
          onPress={() => router.push('/create-group' as any)}
        >
          <Plus size={24} color={Colors.white} />
        </TouchableOpacity>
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
  },
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    height: 48,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    color: Colors.text,
  },
  filterTabs: {
    paddingHorizontal: Spacing.lg,
  },
  filterTabsContent: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  filterTab: {
    width: 110,
    height: 40,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterTabActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterTabText: {
    ...Typography.bodySmall,
    fontWeight: '600' as const,
    color: Colors.text,
    textAlign: 'center',
  },
  filterTabTextActive: {
    color: Colors.white,
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 100,
  },
  groupCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  courseTag: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  courseTagText: {
    ...Typography.caption,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  memberBadge: {
    backgroundColor: Colors.successLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  memberBadgeText: {
    ...Typography.caption,
    fontWeight: '600' as const,
    color: Colors.success,
  },
  groupTitle: {
    ...Typography.h4,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  groupDescription: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  groupMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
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
  fab: {
    position: 'absolute',
    right: Spacing.lg,
    bottom: Spacing.lg,
    width: 56,
    height: 56,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.lg,
  },
});
