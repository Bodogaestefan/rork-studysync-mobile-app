import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { getDatabase } from '@/utils/database';
import { useAuth } from '@/contexts/AuthContext';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { MessageSquare, ChevronRight, Fingerprint, Lock } from 'lucide-react-native';
import { StudyGroup } from '@/types';
import { format } from 'date-fns';
import { generateEncryptionKey, decryptMessage } from '@/utils/encryption';
import * as LocalAuthentication from 'expo-local-authentication';

interface GroupWithLastMessage extends StudyGroup {
  courseCode: string;
  lastMessageText: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export default function MessagesScreen() {
  const { user, biometricsEnabled } = useAuth();
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (biometricsEnabled) {
      handleBiometricAuth();
    } else {
      setIsAuthenticated(true);
    }
  }, [biometricsEnabled]);

  async function handleBiometricAuth() {
    setIsAuthenticating(true);
    setAuthError(null);
    
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate to view messages',
        fallbackLabel: 'Cancel',
        disableDeviceFallback: false,
        cancelLabel: 'Cancel',
      });
      
      if (result.success) {
        setIsAuthenticated(true);
      } else {
        setAuthError('Authentication failed. Please try again.');
      }
    } catch (error) {
      console.error('Biometric auth error:', error);
      setAuthError('An error occurred during authentication.');
    } finally {
      setIsAuthenticating(false);
    }
  }

  const { data: groups = [] } = useQuery({
    queryKey: ['message-groups', user?.id],
    queryFn: async (): Promise<GroupWithLastMessage[]> => {
      if (!user?.id) return [];
      
      const db = getDatabase();
      
      const query = `
        SELECT 
          sg.*,
          c.code as courseCode,
          m.text as lastMessageText,
          m.sentAt as lastMessageAt,
          0 as unreadCount
        FROM study_groups sg
        LEFT JOIN courses c ON sg.courseId = c.id
        LEFT JOIN group_memberships gm ON sg.id = gm.groupId AND gm.userId = ? AND gm.isActive = 1
        LEFT JOIN (
          SELECT groupId, text, sentAt
          FROM messages
          WHERE id IN (
            SELECT MAX(id)
            FROM messages
            GROUP BY groupId
          )
        ) m ON sg.id = m.groupId
        WHERE gm.id IS NOT NULL
        ORDER BY m.sentAt DESC NULLS LAST
      `;

      const results = await db.getAllAsync<any>(query, [user.id]);
      
      return await Promise.all(results.map(async row => {
        const groupKey = await generateEncryptionKey(row.id);
        return {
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
          lastMessageText: row.lastMessageText ? await decryptMessage(row.lastMessageText, groupKey) : null,
          lastMessageAt: row.lastMessageAt,
          unreadCount: row.unreadCount,
        };
      }));
    },
    enabled: !!user?.id,
  });

  function renderGroupItem(group: GroupWithLastMessage) {
    return (
      <TouchableOpacity
        key={group.id}
        style={styles.groupItem}
        onPress={() => router.push(`/chat/${group.id}`)}
      >
        <View style={styles.groupIcon}>
          <MessageSquare size={24} color={Colors.primary} />
        </View>

        <View style={styles.groupContent}>
          <View style={styles.groupHeader}>
            <Text style={styles.groupTitle} numberOfLines={1}>
              {group.title}
            </Text>
            {group.lastMessageAt && (
              <Text style={styles.timestamp}>
                {format(new Date(group.lastMessageAt), 'MMM d')}
              </Text>
            )}
          </View>

          <View style={styles.groupMeta}>
            <Text style={styles.courseCode}>{group.courseCode}</Text>
            {group.lastMessageText && (
              <Text style={styles.lastMessage} numberOfLines={1}>
                {group.lastMessageText}
              </Text>
            )}
          </View>
        </View>

        <ChevronRight size={20} color={Colors.textTertiary} />
      </TouchableOpacity>
    );
  }

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.container}>
          <View style={styles.authGate}>
            <View style={styles.lockIcon}>
              {isAuthenticating ? (
                <ActivityIndicator size="large" color={Colors.primary} />
              ) : (
                <Lock size={64} color={Colors.primary} />
              )}
            </View>
            <Text style={styles.authTitle}>
              {isAuthenticating ? 'Authenticating...' : 'Messages Locked'}
            </Text>
            <Text style={styles.authText}>
              {isAuthenticating
                ? 'Please authenticate to access your messages'
                : 'Biometric authentication is required to view messages'}
            </Text>
            {authError && (
              <Text style={styles.authError}>{authError}</Text>
            )}
            {!isAuthenticating && (
              <TouchableOpacity
                style={styles.authButton}
                onPress={handleBiometricAuth}
              >
                <Fingerprint size={20} color={Colors.white} />
                <Text style={styles.authButtonText}>Authenticate</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Messages</Text>
          <Text style={styles.headerSubtitle}>
            {groups.length} conversation{groups.length !== 1 ? 's' : ''}
          </Text>
        </View>

        {groups.length === 0 ? (
          <View style={styles.emptyState}>
            <MessageSquare size={64} color={Colors.textTertiary} />
            <Text style={styles.emptyTitle}>No conversations yet</Text>
            <Text style={styles.emptyText}>
              Join a study group to start chatting with members
            </Text>
          </View>
        ) : (
          <FlatList
            data={groups}
            keyExtractor={item => item.id}
            renderItem={({ item }) => renderGroupItem(item)}
            contentContainerStyle={styles.listContent}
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
  groupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  groupIcon: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  groupContent: {
    flex: 1,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  groupTitle: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.text,
    flex: 1,
  },
  timestamp: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginLeft: Spacing.sm,
  },
  groupMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  courseCode: {
    ...Typography.caption,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  lastMessage: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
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
  authGate: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  lockIcon: {
    width: 120,
    height: 120,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  authTitle: {
    ...Typography.h2,
    color: Colors.text,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  authText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  authError: {
    ...Typography.body,
    color: Colors.error,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  authButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: Spacing.sm,
  },
  authButtonText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.white,
  },
});
