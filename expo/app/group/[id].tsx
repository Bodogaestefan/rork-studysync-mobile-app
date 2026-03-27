import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getDatabase } from '@/utils/database';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '@/constants/theme';
import {
  Users,
  MapPin,
  Clock,
  Calendar,
  MessageCircle,
  UserPlus,
  UserMinus,
  CheckCircle,
  Lock,
  Trash2,
  XCircle,
} from 'lucide-react-native';
import { StudyGroup, MembershipRole, GroupStatus, UserRole } from '@/types';
import { format } from 'date-fns';


interface GroupDetails extends StudyGroup {
  courseCode: string;
  courseTitle: string;
  creatorName: string;
  memberCount: number;
  isMember: boolean;
  membershipRole: MembershipRole | null;
}

interface SessionInfo {
  id: string;
  topic: string;
  startAt: string;
  endAt: string;
  locationType: string;
  locationValue: string;
  capacity: number;
  rsvpCount: number;
}

interface MemberInfo {
  id: string;
  fullName: string;
  photoUrl: string | null;
  membershipRole: MembershipRole;
  joinedAt: string;
}

export default function GroupDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = typeof params.id === 'string' ? params.id : params.id?.[0] ?? '';
  const { user } = useAuth();
  const { isOnline } = useNetwork();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isJoining, setIsJoining] = useState(false);

  const { data: group, isLoading, refetch } = useQuery({
    queryKey: ['group', id, user?.id],
    enabled: !!id,
    queryFn: async (): Promise<GroupDetails | null> => {
      const db = getDatabase();

      const result = await db.getFirstAsync<any>(
        `
        SELECT 
          sg.*,
          c.code as courseCode,
          c.title as courseTitle,
          u.fullName as creatorName,
          (SELECT COUNT(*) FROM group_memberships WHERE groupId = sg.id AND isActive = 1) as memberCount
        FROM study_groups sg
        LEFT JOIN courses c ON sg.courseId = c.id
        LEFT JOIN users u ON sg.createdBy = u.id
        WHERE sg.id = ?
      `,
        [id]
      );

      if (!result) return null;

      const membershipResult = await db.getFirstAsync<any>(
        'SELECT membershipRole FROM group_memberships WHERE groupId = ? AND userId = ? AND isActive = 1',
        [id, user?.id || '']
      );

      const isMember = !!membershipResult;
      const membershipRole = membershipResult?.membershipRole || null;

      console.log('Group query result - isMember:', isMember, 'membershipRole:', membershipRole);

      return {
        id: result.id,
        courseId: result.courseId,
        title: result.title,
        description: result.description,
        createdBy: result.createdBy,
        isPublic: result.isPublic === 1,
        capacity: result.capacity,
        locationHint: result.locationHint,
        createdAt: result.createdAt,
        updatedAt: result.updatedAt,
        status: result.status,
        courseCode: result.courseCode,
        courseTitle: result.courseTitle,
        creatorName: result.creatorName,
        memberCount: result.memberCount,
        isMember,
        membershipRole,
      };
    },
    refetchOnMount: 'always',
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ['groupSessions', id],
    enabled: !!id,
    queryFn: async (): Promise<SessionInfo[]> => {
      const db = getDatabase();

      const results = await db.getAllAsync<any>(
        `
        SELECT 
          ss.*,
          COUNT(r.id) as rsvpCount
        FROM study_sessions ss
        LEFT JOIN rsvps r ON ss.id = r.sessionId AND r.status = 'Accepted'
        WHERE ss.groupId = ? AND ss.startAt > datetime('now')
        GROUP BY ss.id
        ORDER BY ss.startAt ASC
        LIMIT 5
      `,
        [id]
      );

      return results.map((row) => ({
        id: row.id,
        topic: row.topic,
        startAt: row.startAt,
        endAt: row.endAt,
        locationType: row.locationType,
        locationValue: row.locationValue,
        capacity: row.capacity,
        rsvpCount: row.rsvpCount,
      }));
    },
  });

  const { data: members = [] } = useQuery({
    queryKey: ['groupMembers', id],
    enabled: !!id,
    queryFn: async (): Promise<MemberInfo[]> => {
      const db = getDatabase();

      const results = await db.getAllAsync<any>(
        `
        SELECT 
          u.id,
          u.fullName,
          u.photoUrl,
          gm.membershipRole,
          gm.joinedAt
        FROM group_memberships gm
        JOIN users u ON gm.userId = u.id
        WHERE gm.groupId = ? AND gm.isActive = 1
        ORDER BY gm.membershipRole DESC, gm.joinedAt ASC
      `,
        [id]
      );

      return results.map((row) => ({
        id: row.id,
        fullName: row.fullName,
        photoUrl: row.photoUrl,
        membershipRole: row.membershipRole,
        joinedAt: row.joinedAt,
      }));
    },
  });

  const joinGroupMutation = useMutation({
    mutationFn: async () => {
      if (!id) {
        throw new Error('Missing group id');
      }
      if (!user?.id) {
        throw new Error('Missing user id');
      }
      const { GroupRepository } = await import('@/repositories/GroupRepository');
      const groupRepo = GroupRepository.getInstance();
      
      console.log('Joining group:', id, 'for user:', user.id);
      const membership = await groupRepo.joinGroup(id, user.id, isOnline);
      console.log('Join group result:', membership);
      return membership;
    },
    onSuccess: async () => {
      console.log('Join group success, refetching...');
      await queryClient.invalidateQueries({ queryKey: ['group', id, user?.id] });
      await queryClient.invalidateQueries({ queryKey: ['groupMembers', id] });
      await queryClient.invalidateQueries({ queryKey: ['groups'] });
      await refetch();
      setIsJoining(false);
    },
    onError: (error) => {
      console.error('Failed to join group:', error);
      Alert.alert('Error', `Failed to join group: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setIsJoining(false);
    },
  });

  const leaveGroupMutation = useMutation({
    mutationFn: async () => {
      if (!id) {
        throw new Error('Missing group id');
      }
      if (!user?.id) {
        throw new Error('Missing user id');
      }
      const { GroupRepository } = await import('@/repositories/GroupRepository');
      const groupRepo = GroupRepository.getInstance();
      
      console.log('Leaving group:', id, 'for user:', user.id);
      await groupRepo.leaveGroup(id, user.id);
      
      if (isOnline) {
        const { SyncService } = await import('@/services/SyncService');
        await SyncService.getInstance().syncPendingOperations();
      }
    },
    onSuccess: async () => {
      console.log('Leave group success, refetching...');
      await queryClient.invalidateQueries({ queryKey: ['group', id, user?.id] });
      await queryClient.invalidateQueries({ queryKey: ['groupMembers', id] });
      await queryClient.invalidateQueries({ queryKey: ['groups'] });
      await refetch();
      setIsJoining(false);
    },
    onError: (error) => {
      console.error('Failed to leave group:', error);
      Alert.alert('Error', 'Failed to leave group. Please try again.');
      setIsJoining(false);
    },
  });

  const deleteGroupMutation = useMutation({
    mutationFn: async () => {
      if (!id) {
        throw new Error('Missing group id');
      }
      const { GroupRepository } = await import('@/repositories/GroupRepository');
      const groupRepo = GroupRepository.getInstance();
      await groupRepo.deleteGroup(id, isOnline);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      Alert.alert('Success', 'Group deleted successfully', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (error) => {
      console.error('Failed to delete group:', error);
      Alert.alert('Error', `Failed to delete group: ${error instanceof Error ? error.message : 'Unknown error'}`);
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      if (!id) {
        throw new Error('Missing group id');
      }
      const { GroupRepository } = await import('@/repositories/GroupRepository');
      const groupRepo = GroupRepository.getInstance();
      await groupRepo.removeMember(id, memberId, isOnline);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group', id] });
      queryClient.invalidateQueries({ queryKey: ['groupMembers', id] });
    },
    onError: (error) => {
      console.error('Failed to remove member:', error);
      Alert.alert('Error', `Failed to remove member: ${error instanceof Error ? error.message : 'Unknown error'}`);
    },
  });

  function handleJoinLeave() {
    if (!group) return;

    if (group.isMember) {
      Alert.alert('Leave Group', 'Are you sure you want to leave this group?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () => {
            setIsJoining(true);
            leaveGroupMutation.mutate();
          },
        },
      ]);
    } else {
      if (group.memberCount >= group.capacity) {
        Alert.alert('Group Full', 'This group has reached its capacity.');
        return;
      }

      if (group.status === GroupStatus.Locked) {
        Alert.alert(
          'Group Locked',
          'This group is locked and requires moderator approval to join.'
        );
        return;
      }

      setIsJoining(true);
      joinGroupMutation.mutate();
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!group) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Group not found</Text>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isAtCapacity = group.memberCount >= group.capacity;
  const canJoin = !group.isMember && !isAtCapacity && group.status === GroupStatus.Active;
  const isModerator = user?.role === UserRole.Moderator;
  const isOwner = group.createdBy === user?.id;
  const canModerate = isModerator || isOwner;

  function handleDeleteGroup() {
    Alert.alert(
      'Delete Group',
      'Are you sure you want to delete this group? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteGroupMutation.mutate(),
        },
      ]
    );
  }

  function handleRemoveMember(memberId: string, memberName: string) {
    Alert.alert(
      'Remove Member',
      `Are you sure you want to remove ${memberName} from this group?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeMemberMutation.mutate(memberId),
        },
      ]
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <Stack.Screen
        options={{
          title: '',
          headerShown: true,
          headerTransparent: true,
          headerTintColor: Colors.white,
          headerStyle: {
            backgroundColor: 'transparent',
          },
        }}
      />

      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.courseTag}>
            <Text style={styles.courseTagText}>{group.courseCode}</Text>
          </View>

          {group.status === GroupStatus.Locked && (
            <View style={styles.statusBadge}>
              <Lock size={12} color={Colors.warning} />
              <Text style={styles.statusBadgeText}>Locked</Text>
            </View>
          )}

          {group.isMember && (
            <View style={styles.memberBadge}>
              <CheckCircle size={12} color={Colors.success} />
              <Text style={styles.memberBadgeText}>Member</Text>
            </View>
          )}
        </View>

        <Text style={styles.title}>{group.title}</Text>
        <Text style={styles.subtitle}>{group.courseTitle}</Text>

        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Users size={20} color={Colors.primary} />
            <Text style={styles.statText}>
              {group.memberCount}/{group.capacity} members
            </Text>
          </View>

          {group.locationHint && (
            <View style={styles.statItem}>
              <MapPin size={20} color={Colors.primary} />
              <Text style={styles.statText}>{group.locationHint}</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.description}>{group.description}</Text>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Upcoming Sessions</Text>
            <Text style={styles.sectionCount}>{sessions.length}</Text>
          </View>

          {sessions.length === 0 ? (
            <View style={styles.emptyState}>
              <Calendar size={32} color={Colors.textTertiary} />
              <Text style={styles.emptyText}>No upcoming sessions</Text>
            </View>
          ) : (
            sessions.map((session) => (
              <View key={session.id} style={styles.sessionCard}>
                <View style={styles.sessionHeader}>
                  <Text style={styles.sessionTopic}>{session.topic}</Text>
                  <View
                    style={[
                      styles.locationTypeBadge,
                      session.locationType === 'Online' && styles.locationTypeOnline,
                    ]}
                  >
                    <Text style={styles.locationTypeText}>{session.locationType}</Text>
                  </View>
                </View>

                <View style={styles.sessionDetail}>
                  <Clock size={16} color={Colors.textSecondary} />
                  <Text style={styles.sessionDetailText}>
                    {format(new Date(session.startAt), 'MMM d, h:mm a')} -{' '}
                    {format(new Date(session.endAt), 'h:mm a')}
                  </Text>
                </View>

                <View style={styles.sessionDetail}>
                  <MapPin size={16} color={Colors.textSecondary} />
                  <Text style={styles.sessionDetailText}>{session.locationValue}</Text>
                </View>

                <View style={styles.sessionDetail}>
                  <Users size={16} color={Colors.textSecondary} />
                  <Text style={styles.sessionDetailText}>
                    {session.rsvpCount}/{session.capacity} attending
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Members</Text>
            <Text style={styles.sectionCount}>{members.length}</Text>
          </View>

          {members.length === 0 ? (
            <View style={styles.emptyState}>
              <Users size={32} color={Colors.textTertiary} />
              <Text style={styles.emptyText}>No members yet</Text>
            </View>
          ) : (
            members.map((member) => (
              <View key={member.id} style={styles.memberCard}>
                <View style={styles.memberAvatar}>
                  <Text style={styles.memberAvatarText}>
                    {member.fullName.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>{member.fullName}</Text>
                  <Text style={styles.memberRole}>
                    {member.membershipRole === MembershipRole.Owner ? 'Owner' : 'Member'}
                  </Text>
                </View>
                {canModerate && member.id !== user?.id && member.membershipRole !== MembershipRole.Owner && (
                  <TouchableOpacity
                    style={styles.removeMemberButton}
                    onPress={() => handleRemoveMember(member.id, member.fullName)}
                  >
                    <XCircle size={20} color={Colors.error} />
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}
        </View>

        {group.isMember && (
          <TouchableOpacity
            style={styles.chatButton}
            onPress={() => router.push(`/chat/${group.id}`)}
          >
            <MessageCircle size={20} color={Colors.primary} />
            <Text style={styles.chatButtonText}>Open Group Chat</Text>
          </TouchableOpacity>
        )}

        {canModerate && (
          <TouchableOpacity
            style={styles.deleteGroupButton}
            onPress={handleDeleteGroup}
            disabled={deleteGroupMutation.isPending}
          >
            {deleteGroupMutation.isPending ? (
              <ActivityIndicator color={Colors.error} />
            ) : (
              <>
                <Trash2 size={20} color={Colors.error} />
                <Text style={styles.deleteGroupButtonText}>Delete Group</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <View style={styles.bottomBar}>
        {group.isMember ? (
          <TouchableOpacity
            style={styles.leaveButton}
            onPress={handleJoinLeave}
            disabled={isJoining}
          >
            {isJoining ? (
              <ActivityIndicator color={Colors.error} />
            ) : (
              <>
                <UserMinus size={20} color={Colors.error} />
                <Text style={styles.leaveButtonText}>Leave Group</Text>
              </>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.joinButton,
              (!canJoin || isJoining) && styles.joinButtonDisabled,
            ]}
            onPress={handleJoinLeave}
            disabled={!canJoin || isJoining}
          >
            {isJoining ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <>
                <UserPlus size={20} color={Colors.white} />
                <Text style={styles.joinButtonText}>
                  {isAtCapacity
                    ? 'Group Full'
                    : group.status === GroupStatus.Locked
                    ? 'Locked'
                    : 'Join Group'}
                </Text>
              </>
            )}
          </TouchableOpacity>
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
  content: {
    paddingBottom: 100,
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
  errorText: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: Spacing.lg,
  },
  backButton: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.lg,
  },
  backButtonText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: 80,
    paddingBottom: Spacing.md,
  },
  courseTag: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  courseTagText: {
    ...Typography.bodySmall,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.warningLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  statusBadgeText: {
    ...Typography.caption,
    fontWeight: '600' as const,
    color: Colors.warning,
  },
  memberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.successLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  memberBadgeText: {
    ...Typography.caption,
    fontWeight: '600' as const,
    color: Colors.success,
  },
  title: {
    ...Typography.h2,
    color: Colors.text,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  statText: {
    ...Typography.body,
    color: Colors.text,
  },
  section: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...Typography.h4,
    color: Colors.text,
  },
  sectionCount: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  description: {
    ...Typography.body,
    color: Colors.textSecondary,
    lineHeight: 24,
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
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.sm,
  },
  sessionTopic: {
    ...Typography.h4,
    color: Colors.text,
    flex: 1,
  },
  locationTypeBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  locationTypeOnline: {
    backgroundColor: Colors.successLight,
  },
  locationTypeText: {
    ...Typography.caption,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  sessionDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  sessionDetailText: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  memberAvatarText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  memberRole: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  removeMemberButton: {
    padding: Spacing.sm,
  },
  deleteGroupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    borderWidth: 2,
    borderColor: Colors.error,
  },
  deleteGroupButtonText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.error,
  },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  chatButtonText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  bottomSpacer: {
    height: 20,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    padding: Spacing.lg,
    ...Shadows.lg,
  },
  joinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.lg,
  },
  joinButtonDisabled: {
    backgroundColor: Colors.textTertiary,
  },
  joinButtonText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  leaveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    borderWidth: 2,
    borderColor: Colors.error,
  },
  leaveButtonText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.error,
  },
});
