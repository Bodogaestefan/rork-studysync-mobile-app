import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, Stack } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageService } from '@/services/MessageService';
import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { Send, Flag, Trash2 } from 'lucide-react-native';
import { Message } from '@/types';
import { format } from 'date-fns';

export default function GroupChatScreen() {
  const { id: groupId } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { isOnline } = useNetwork();
  const [messageText, setMessageText] = useState('');
  const flatListRef = useRef<FlatList>(null);
  const queryClient = useQueryClient();
  const messageService = MessageService.getInstance();

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['messages', groupId, user?.id],
    queryFn: async () => {
      if (!user?.id || !groupId) return [];
      return await messageService.getMessages(groupId as string, user.id);
    },
    enabled: !!user?.id && !!groupId,
  });

  const sendMutation = useMutation({
    mutationFn: async (text: string) => {
      if (!user?.id || !groupId) throw new Error('Missing user or group');
      return await messageService.sendMessage(groupId as string, user.id, text, isOnline);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', groupId] });
      setMessageText('');
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    },
  });

  const flagMutation = useMutation({
    mutationFn: async (messageId: string) => {
      return await messageService.flagMessage(messageId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', groupId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (messageId: string) => {
      return await messageService.deleteMessage(messageId, isOnline);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', groupId] });
    },
  });

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 100);
    }
  }, [messages.length]);

  function handleSend() {
    const trimmed = messageText.trim();
    if (trimmed && !sendMutation.isPending) {
      sendMutation.mutate(trimmed);
    }
  }

  function renderMessage(message: Message) {
    const isOwn = message.authorId === user?.id;
    const showActions = isOwn || user?.role === 'Moderator';

    return (
      <View
        key={message.id}
        style={[
          styles.messageContainer,
          isOwn ? styles.ownMessage : styles.otherMessage,
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            isOwn ? styles.ownBubble : styles.otherBubble,
          ]}
        >
          <Text
            style={[
              styles.messageText,
              isOwn ? styles.ownText : styles.otherText,
            ]}
          >
            {message.text}
          </Text>
          <Text
            style={[
              styles.timestamp,
              isOwn ? styles.ownTimestamp : styles.otherTimestamp,
            ]}
          >
            {format(new Date(message.sentAt), 'HH:mm')}
          </Text>
        </View>

        {showActions && (
          <View style={styles.messageActions}>
            <TouchableOpacity
              onPress={() => flagMutation.mutate(message.id)}
              style={styles.actionButton}
            >
              <Flag size={16} color={Colors.textTertiary} />
            </TouchableOpacity>
            {user?.role === 'Moderator' && (
              <TouchableOpacity
                onPress={() => deleteMutation.mutate(message.id)}
                style={styles.actionButton}
              >
                <Trash2 size={16} color={Colors.error} />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Group Chat' }} />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No messages yet</Text>
            <Text style={styles.emptySubtext}>Be the first to send a message!</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={item => item.id}
            renderItem={({ item }) => renderMessage(item)}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          />
        )}

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            value={messageText}
            onChangeText={setMessageText}
            placeholder="Type a message..."
            placeholderTextColor={Colors.textTertiary}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            onPress={handleSend}
            disabled={!messageText.trim() || sendMutation.isPending}
            style={[
              styles.sendButton,
              (!messageText.trim() || sendMutation.isPending) && styles.sendButtonDisabled,
            ]}
          >
            {sendMutation.isPending ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <Send size={20} color={Colors.white} />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  emptyText: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  emptySubtext: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  messagesList: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  messageContainer: {
    marginBottom: Spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  ownMessage: {
    justifyContent: 'flex-end',
  },
  otherMessage: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '75%',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  ownBubble: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 4,
  },
  otherBubble: {
    backgroundColor: Colors.surface,
    borderBottomLeftRadius: 4,
  },
  messageText: {
    ...Typography.body,
    marginBottom: 4,
  },
  ownText: {
    color: Colors.white,
  },
  otherText: {
    color: Colors.text,
  },
  timestamp: {
    ...Typography.caption,
    fontSize: 11,
  },
  ownTimestamp: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  otherTimestamp: {
    color: Colors.textTertiary,
  },
  messageActions: {
    flexDirection: 'row',
    marginLeft: Spacing.sm,
    gap: 4,
  },
  actionButton: {
    padding: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  input: {
    flex: 1,
    ...Typography.body,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginRight: Spacing.sm,
    maxHeight: 100,
    minHeight: 40,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: Colors.textTertiary,
  },
});
