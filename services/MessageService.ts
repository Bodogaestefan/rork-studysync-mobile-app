import { SyncService } from '@/services/SyncService';
import { Message, OperationType } from '@/types';
import { generateUUID } from '@/utils/uuid';
import { encryptMessage, decryptMessage, generateEncryptionKey } from '@/utils/encryption';
import { getDatabase } from '@/utils/database';

export class MessageService {
  private static instance: MessageService;
  
  static getInstance(): MessageService {
    if (!MessageService.instance) {
      MessageService.instance = new MessageService();
    }
    return MessageService.instance;
  }
  
  async sendMessage(groupId: string, authorId: string, text: string, isOnline: boolean): Promise<Message> {
    const encryptionKey = await generateEncryptionKey(groupId);
    const encryptedText = await encryptMessage(text, encryptionKey);
    const syncService = SyncService.getInstance();
    
    const message: Message = {
      id: generateUUID(),
      groupId,
      authorId,
      text: encryptedText,
      sentAt: new Date().toISOString(),
      isFlagged: false,
    };
    
    const localDb = getDatabase();
    await localDb.runAsync(
      'INSERT INTO messages (id, groupId, authorId, text, sentAt, isFlagged) VALUES (?, ?, ?, ?, ?, ?)',
      [message.id, message.groupId, message.authorId, message.text, message.sentAt, message.isFlagged ? 1 : 0]
    );
    
    await syncService.queueOperation(OperationType.SendMessage, message.id, message);
    
    if (isOnline) {
      await syncService.syncPendingOperations();
    }
    
    return message;
  }
  
  async getMessages(groupId: string, currentUserId: string): Promise<Message[]> {
    const localDb = getDatabase();
    const messages = await localDb.getAllAsync<Message>(
      'SELECT * FROM messages WHERE groupId = ? ORDER BY sentAt ASC',
      [groupId]
    );
    
    const encryptionKey = await generateEncryptionKey(groupId);
    
    const decryptedMessages = await Promise.all(
      messages.map(async (msg) => ({
        ...msg,
        text: await decryptMessage(msg.text, encryptionKey),
        isFlagged: Boolean(msg.isFlagged),
      }))
    );
    
    return decryptedMessages;
  }
  

  async flagMessage(messageId: string): Promise<void> {
    const localDb = getDatabase();
    await localDb.runAsync(
      'UPDATE messages SET isFlagged = 1 WHERE id = ?',
      [messageId]
    );
  }
  
  async deleteMessage(messageId: string, isOnline: boolean): Promise<void> {
    const localDb = getDatabase();
    const syncService = SyncService.getInstance();
    
    await localDb.runAsync('DELETE FROM messages WHERE id = ?', [messageId]);
    
    await syncService.queueOperation(OperationType.DeleteMessage, messageId, { messageId });
    
    if (isOnline) {
      await syncService.syncPendingOperations();
    }
  }
}
