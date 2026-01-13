import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  query, 
  where, 
  orderBy,
  Timestamp,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { db as firestore } from '@/utils/firebase';
import { getDatabase, DatabaseInterface } from '@/utils/database';
import { 
  PendingOperation, 
  OperationType, 
  OperationStatus,
  StudyGroup,
  Message,
  User,
  Course,
  GroupMembership
} from '@/types';
import { generateUUID } from '@/utils/uuid';

export class SyncService {
  private static instance: SyncService;
  private syncInProgress = false;
  private listeners: Unsubscribe[] = [];
  
  static getInstance(): SyncService {
    if (!SyncService.instance) {
      SyncService.instance = new SyncService();
    }
    return SyncService.instance;
  }

  async queueOperation(type: OperationType, entityId: string, payload: any): Promise<void> {
    const db = getDatabase();
    
    let payloadJson: string;
    try {
      payloadJson = JSON.stringify(payload);
      console.log('Stringified payload:', payloadJson);
    } catch (error) {
      console.error('Failed to stringify payload:', payload, error);
      throw new Error(`Failed to stringify payload: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    
    const operation: PendingOperation = {
      id: generateUUID(),
      type,
      entityId,
      payloadJson,
      createdAt: new Date().toISOString(),
      status: OperationStatus.Pending,
      retryCount: 0,
      lastError: null,
    };

    try {
      await db.runAsync(
        'INSERT INTO pending_operations (id, type, entityId, payloadJson, createdAt, status, retryCount, lastError) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [operation.id, operation.type, operation.entityId, operation.payloadJson, operation.createdAt, operation.status, operation.retryCount, operation.lastError]
      );
      console.log('Queued operation:', type, entityId);
    } catch (error) {
      console.error('Failed to insert operation into database:', error);
      throw error;
    }
  }

  async clearCorruptedOperations(): Promise<void> {
    try {
      const db = getDatabase();
      
      // Delete failed operations
      await db.runAsync(
        'DELETE FROM pending_operations WHERE status = ?',
        [OperationStatus.Failed]
      );
      
      // Get all pending operations
      const allOps = await db.getAllAsync<PendingOperation>(
        'SELECT * FROM pending_operations WHERE status = ?',
        [OperationStatus.Pending]
      );
      
      console.log(`Checking ${allOps.length} pending operations for corruption...`);
      
      for (const op of allOps) {
        let shouldDelete = false;
        
        // Check for empty or null payload
        if (!op.payloadJson) {
          console.log('Removing operation with empty payload:', op.id);
          shouldDelete = true;
        } else if (typeof op.payloadJson === 'string') {
          try {
            const trimmed = op.payloadJson.trim();
            if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
              console.log('Removing operation with invalid JSON format:', op.id, 'starts with:', trimmed?.substring(0, 10));
              shouldDelete = true;
            } else {
              JSON.parse(trimmed);
            }
          } catch (parseErr) {
            console.log('Removing operation with unparseable JSON:', op.id, parseErr);
            shouldDelete = true;
          }
        }
        
        if (shouldDelete) {
          try {
            await db.runAsync('DELETE FROM pending_operations WHERE id = ?', [op.id]);
          } catch (deleteErr) {
            console.error('Failed to delete corrupted operation:', op.id, deleteErr);
          }
        }
      }
      
      console.log('Cleared corrupted operations');
    } catch (error) {
      console.error('Error in clearCorruptedOperations:', error);
    }
  }

  async clearAllPendingOperations(): Promise<void> {
    try {
      const db = getDatabase();
      await db.runAsync('DELETE FROM pending_operations');
      console.log('Cleared all pending operations');
    } catch (error) {
      console.error('Failed to clear all pending operations:', error);
    }
  }

  async syncPendingOperations(): Promise<void> {
    if (this.syncInProgress) {
      console.log('Sync already in progress');
      return;
    }

    this.syncInProgress = true;
    console.log('Starting sync of pending operations');

    try {
      const db = getDatabase();
      
      await this.clearCorruptedOperations();
      
      const operations = await db.getAllAsync<PendingOperation>(
        'SELECT * FROM pending_operations WHERE status = ? ORDER BY createdAt ASC',
        [OperationStatus.Pending]
      );

      console.log(`Found ${operations.length} pending operations`);

      for (const operation of operations) {
        try {
          await this.processPendingOperation(operation);
          await db.runAsync(
            'UPDATE pending_operations SET status = ? WHERE id = ?',
            [OperationStatus.Done, operation.id]
          );
        } catch (error) {
          console.error('Failed to sync operation:', operation.type, error);
          try {
            await db.runAsync(
              'DELETE FROM pending_operations WHERE id = ?',
              [operation.id]
            );
          } catch (deleteErr) {
            console.error('Failed to delete corrupted operation:', deleteErr);
          }
        }
      }

      console.log('Sync completed');
    } catch (error) {
      console.error('Sync error (non-fatal):', error);
    } finally {
      this.syncInProgress = false;
    }
  }

  private async processPendingOperation(operation: PendingOperation): Promise<void> {
    console.log('Processing operation:', operation.type, 'id:', operation.id);
    console.log('Raw payloadJson:', operation.payloadJson, 'type:', typeof operation.payloadJson);
    
    let payload: any;
    
    if (!operation.payloadJson) {
      console.error('Empty payloadJson for operation:', operation.id);
      throw new Error('Empty payloadJson');
    }
    
    try {
      if (typeof operation.payloadJson === 'object' && operation.payloadJson !== null) {
        payload = operation.payloadJson;
      } else if (typeof operation.payloadJson === 'string') {
        const trimmed = operation.payloadJson.trim();
        if (!trimmed) {
          throw new Error('Empty payload string');
        }
        if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
          console.error('Invalid JSON format, starts with:', trimmed.substring(0, 20));
          console.log('Deleting corrupted pending operation (invalid JSON prefix):', operation.id);
          try {
            const db = getDatabase();
            await db.runAsync('DELETE FROM pending_operations WHERE id = ?', [operation.id]);
          } catch (deleteErr) {
            console.error('Failed deleting corrupted operation:', operation.id, deleteErr);
          }
          return;
        }

        try {
          payload = JSON.parse(trimmed);
        } catch (jsonErr) {
          console.error('JSON parse failed for operation:', operation.id, jsonErr);
          console.log('Deleting corrupted pending operation (unparseable JSON):', operation.id);
          try {
            const db = getDatabase();
            await db.runAsync('DELETE FROM pending_operations WHERE id = ?', [operation.id]);
          } catch (deleteErr) {
            console.error('Failed deleting corrupted operation:', operation.id, deleteErr);
          }
          return;
        }
      } else {
        throw new Error(`Invalid payloadJson type: ${typeof operation.payloadJson}`);
      }
    } catch (parseError) {
      console.error('JSON parse error for operation:', operation.id, parseError);
      console.log('Deleting corrupted pending operation (parse error):', operation.id);
      try {
        const db = getDatabase();
        await db.runAsync('DELETE FROM pending_operations WHERE id = ?', [operation.id]);
      } catch (deleteErr) {
        console.error('Failed deleting corrupted operation:', operation.id, deleteErr);
      }
      return;
    }
    
    console.log('Parsed payload successfully:', payload);

    switch (operation.type) {
      case OperationType.CreateGroup:
        await this.syncGroupToFirestore(payload);
        break;
      case OperationType.SendMessage:
        await this.syncMessageToFirestore(payload);
        break;
      case OperationType.JoinGroup:
        await this.syncMembershipToFirestore(payload);
        break;
      case OperationType.DeleteGroup:
        await this.syncGroupDeletionToFirestore(payload.groupId);
        break;
      case OperationType.RemoveMember:
        await this.syncMemberRemovalToFirestore(payload.groupId, payload.userId);
        break;
      case OperationType.DeleteMessage:
        await this.syncMessageDeletionToFirestore(payload.messageId);
        break;
      default:
        console.warn('Unknown operation type:', operation.type);
    }
  }

  private async syncGroupToFirestore(group: StudyGroup): Promise<void> {
    const groupRef = doc(firestore, 'study_groups', group.id);
    await setDoc(groupRef, {
      ...group,
      isPublic: group.isPublic,
      createdAt: Timestamp.fromDate(new Date(group.createdAt)),
      updatedAt: Timestamp.fromDate(new Date(group.updatedAt)),
    });
    console.log('Synced group to Firestore:', group.id);
  }

  private async syncMessageToFirestore(message: Message): Promise<void> {
    const messageRef = doc(firestore, 'messages', message.id);
    await setDoc(messageRef, {
      ...message,
      sentAt: Timestamp.fromDate(new Date(message.sentAt)),
    });
    console.log('Synced message to Firestore:', message.id);
  }

  private async syncMembershipToFirestore(membership: GroupMembership): Promise<void> {
    try {
      const membershipRef = doc(firestore, 'group_memberships', membership.id);
      await setDoc(membershipRef, {
        id: membership.id,
        groupId: membership.groupId,
        userId: membership.userId,
        membershipRole: membership.membershipRole,
        isActive: membership.isActive,
        joinedAt: Timestamp.fromDate(new Date(membership.joinedAt)),
      }, { merge: true });
      console.log('Synced membership to Firestore:', membership.id);
    } catch (error) {
      console.error('Error syncing membership:', error);
      throw error;
    }
  }

  private async syncGroupDeletionToFirestore(groupId: string): Promise<void> {
    try {
      const groupRef = doc(firestore, 'study_groups', groupId);
      await setDoc(groupRef, {
        status: 'Archived',
        updatedAt: Timestamp.now(),
      }, { merge: true });
      console.log('Synced group deletion to Firestore:', groupId);
    } catch (error) {
      console.error('Error syncing group deletion:', error);
      throw new Error(`Failed to delete group: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async syncMemberRemovalToFirestore(groupId: string, userId: string): Promise<void> {
    try {
      const db = getDatabase();
      const memberships = await db.getAllAsync<any>(
        'SELECT id FROM group_memberships WHERE groupId = ? AND userId = ?',
        [groupId, userId]
      );
      
      if (memberships.length === 0) {
        console.warn('No memberships found to remove:', groupId, userId);
        return;
      }
      
      for (const membership of memberships) {
        const membershipRef = doc(firestore, 'group_memberships', membership.id);
        await setDoc(membershipRef, {
          isActive: false,
        }, { merge: true });
      }
      console.log('Synced member removal to Firestore:', groupId, userId);
    } catch (error) {
      console.error('Error syncing member removal:', error);
      throw new Error(`Failed to remove member: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async syncMessageDeletionToFirestore(messageId: string): Promise<void> {
    const { deleteDoc } = await import('firebase/firestore');
    const messageRef = doc(firestore, 'messages', messageId);
    await deleteDoc(messageRef);
    console.log('Synced message deletion to Firestore:', messageId);
  }

  async pullFromFirestore(userId: string): Promise<void> {
    console.log('Pulling data from Firestore for user:', userId);
    
    try {
      await this.pullUsers();
      await this.pullCourses();
      await this.pullGroups();
      await this.pullMemberships(userId);
      await this.pullMessages(userId);
      console.log('Pull from Firestore completed');
    } catch (error) {
      console.error('Failed to pull from Firestore:', error);
      throw error;
    }
  }

  private async pullUsers(): Promise<void> {
    const db = getDatabase();
    const usersSnapshot = await getDocs(collection(firestore, 'users'));
    
    for (const docSnap of usersSnapshot.docs) {
      const user = docSnap.data() as any;
      const userData: User = {
        id: user.id,
        fullName: user.fullName,
        email: user.email || null,
        role: user.role,
        photoUrl: user.photoUrl || null,
        createdAt: user.createdAt?.toDate?.()?.toISOString() || user.createdAt,
        updatedAt: user.updatedAt?.toDate?.()?.toISOString() || user.updatedAt,
        authProvider: user.authProvider,
      };

      const existing = await db.getFirstAsync<any>(
        'SELECT id FROM users WHERE id = ?',
        [userData.id]
      );

      if (!existing) {
        await db.runAsync(
          'INSERT OR REPLACE INTO users (id, fullName, email, role, photoUrl, createdAt, updatedAt, authProvider) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [userData.id, userData.fullName, userData.email, userData.role, userData.photoUrl, userData.createdAt, userData.updatedAt, userData.authProvider]
        );
      }
    }
    console.log('Pulled users from Firestore');
  }

  private async pullCourses(): Promise<void> {
    const db = getDatabase();
    const coursesSnapshot = await getDocs(collection(firestore, 'courses'));
    
    for (const docSnap of coursesSnapshot.docs) {
      const course = docSnap.data() as any;
      const courseData: Course = {
        id: course.id,
        code: course.code,
        title: course.title,
        term: course.term,
        ownerOrg: course.ownerOrg,
        createdAt: course.createdAt?.toDate?.()?.toISOString() || course.createdAt,
        updatedAt: course.updatedAt?.toDate?.()?.toISOString() || course.updatedAt,
      };

      await db.runAsync(
        'INSERT OR REPLACE INTO courses (id, code, title, term, ownerOrg, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [courseData.id, courseData.code, courseData.title, courseData.term, courseData.ownerOrg, courseData.createdAt, courseData.updatedAt]
      );
    }
    console.log('Pulled courses from Firestore');
  }

  private async pullGroups(): Promise<void> {
    const db = getDatabase();
    const groupsSnapshot = await getDocs(collection(firestore, 'study_groups'));
    
    for (const docSnap of groupsSnapshot.docs) {
      const group = docSnap.data() as any;
      const groupData: StudyGroup = {
        id: group.id,
        courseId: group.courseId,
        title: group.title,
        description: group.description,
        createdBy: group.createdBy,
        isPublic: group.isPublic === true,
        capacity: group.capacity,
        locationHint: group.locationHint || null,
        createdAt: group.createdAt?.toDate?.()?.toISOString() || group.createdAt,
        updatedAt: group.updatedAt?.toDate?.()?.toISOString() || group.updatedAt,
        status: group.status,
      };

      await db.runAsync(
        'INSERT OR REPLACE INTO study_groups (id, courseId, title, description, createdBy, isPublic, capacity, locationHint, createdAt, updatedAt, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [groupData.id, groupData.courseId, groupData.title, groupData.description, groupData.createdBy, groupData.isPublic ? 1 : 0, groupData.capacity, groupData.locationHint, groupData.createdAt, groupData.updatedAt, groupData.status]
      );
    }
    console.log('Pulled groups from Firestore');
  }

  private async pullMemberships(userId: string): Promise<void> {
    const db = getDatabase();
    const membershipsQuery = query(
      collection(firestore, 'group_memberships')
    );
    const membershipsSnapshot = await getDocs(membershipsQuery);
    
    for (const docSnap of membershipsSnapshot.docs) {
      const membership = docSnap.data() as any;
      const membershipData: GroupMembership = {
        id: membership.id,
        groupId: membership.groupId,
        userId: membership.userId,
        membershipRole: membership.membershipRole,
        joinedAt: membership.joinedAt?.toDate?.()?.toISOString() || membership.joinedAt,
        isActive: membership.isActive === true,
      };

      await db.runAsync(
        'INSERT OR REPLACE INTO group_memberships (id, groupId, userId, membershipRole, joinedAt, isActive) VALUES (?, ?, ?, ?, ?, ?)',
        [membershipData.id, membershipData.groupId, membershipData.userId, membershipData.membershipRole, membershipData.joinedAt, membershipData.isActive ? 1 : 0]
      );
    }
    console.log('Pulled memberships from Firestore');
  }

  private async pullMessages(userId: string): Promise<void> {
    const db = getDatabase();
    const userGroups = await db.getAllAsync<GroupMembership>(
      'SELECT * FROM group_memberships WHERE userId = ? AND isActive = 1',
      [userId]
    );

    for (const membership of userGroups) {
      const messagesQuery = query(
        collection(firestore, 'messages'),
        where('groupId', '==', membership.groupId),
        orderBy('sentAt', 'asc')
      );
      const messagesSnapshot = await getDocs(messagesQuery);
      
      for (const docSnap of messagesSnapshot.docs) {
        const message = docSnap.data() as any;
        const messageData: Message = {
          id: message.id,
          groupId: message.groupId,
          authorId: message.authorId,
          text: message.text,
          sentAt: message.sentAt?.toDate?.()?.toISOString() || message.sentAt,
          isFlagged: message.isFlagged === true,
        };

        const existing = await db.getFirstAsync<any>(
          'SELECT id FROM messages WHERE id = ?',
          [messageData.id]
        );

        if (!existing) {
          await db.runAsync(
            'INSERT INTO messages (id, groupId, authorId, text, sentAt, isFlagged) VALUES (?, ?, ?, ?, ?, ?)',
            [messageData.id, messageData.groupId, messageData.authorId, messageData.text, messageData.sentAt, messageData.isFlagged ? 1 : 0]
          );
        }
      }
    }
    console.log('Pulled messages from Firestore');
  }

  setupRealtimeListeners(userId: string): void {
    this.clearListeners();

    const messagesListener = this.listenToMessages(userId);
    const groupsListener = this.listenToGroups();
    
    this.listeners.push(messagesListener, groupsListener);
    console.log('Realtime listeners set up');
  }

  private listenToMessages(userId: string): Unsubscribe {
    return onSnapshot(
      query(collection(firestore, 'messages'), orderBy('sentAt', 'desc')),
      async (snapshot) => {
        const db = getDatabase();
        for (const change of snapshot.docChanges()) {
          if (change.type === 'added') {
            const message = change.doc.data() as any;
            const messageData: Message = {
              id: message.id,
              groupId: message.groupId,
              authorId: message.authorId,
              text: message.text,
              sentAt: message.sentAt?.toDate?.()?.toISOString() || message.sentAt,
              isFlagged: message.isFlagged === true,
            };

            const existing = await db.getFirstAsync<any>(
              'SELECT id FROM messages WHERE id = ?',
              [messageData.id]
            );

            if (!existing) {
              await db.runAsync(
                'INSERT INTO messages (id, groupId, authorId, text, sentAt, isFlagged) VALUES (?, ?, ?, ?, ?, ?)',
                [messageData.id, messageData.groupId, messageData.authorId, messageData.text, messageData.sentAt, messageData.isFlagged ? 1 : 0]
              );
              console.log('New message synced from Firestore:', messageData.id);
            }
          }
        }
      }
    );
  }

  private listenToGroups(): Unsubscribe {
    return onSnapshot(collection(firestore, 'study_groups'), async (snapshot) => {
      const db = getDatabase();
      for (const change of snapshot.docChanges()) {
        if (change.type === 'added' || change.type === 'modified') {
          const group = change.doc.data() as any;
          const groupData: StudyGroup = {
            id: group.id,
            courseId: group.courseId,
            title: group.title,
            description: group.description,
            createdBy: group.createdBy,
            isPublic: group.isPublic === true,
            capacity: group.capacity,
            locationHint: group.locationHint || null,
            createdAt: group.createdAt?.toDate?.()?.toISOString() || group.createdAt,
            updatedAt: group.updatedAt?.toDate?.()?.toISOString() || group.updatedAt,
            status: group.status,
          };

          await db.runAsync(
            'INSERT OR REPLACE INTO study_groups (id, courseId, title, description, createdBy, isPublic, capacity, locationHint, createdAt, updatedAt, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [groupData.id, groupData.courseId, groupData.title, groupData.description, groupData.createdBy, groupData.isPublic ? 1 : 0, groupData.capacity, groupData.locationHint, groupData.createdAt, groupData.updatedAt, groupData.status]
          );
          console.log('Group synced from Firestore:', groupData.id);
        }
      }
    });
  }

  clearListeners(): void {
    this.listeners.forEach(unsubscribe => unsubscribe());
    this.listeners = [];
    console.log('Cleared all listeners');
  }

  async syncAllLocalDataToFirestore(userId: string): Promise<void> {
    console.log('Starting full sync of local data to Firestore...');
    
    try {
      const db = getDatabase();
      
      await this.syncUsersToFirestore(db);
      await this.syncCoursesToFirestore(db);
      await this.syncGroupsToFirestore(db);
      await this.syncMembershipsToFirestore(db, userId);
      await this.syncMessagesToFirestore(db, userId);
      
      console.log('Full sync to Firestore completed successfully');
    } catch (error) {
      console.error('Failed to sync all data to Firestore:', error);
      throw error;
    }
  }

  private async syncUsersToFirestore(db: DatabaseInterface): Promise<void> {
    const users = await db.getAllAsync<User>('SELECT * FROM users');
    console.log(`Syncing ${users.length} users to Firestore...`);
    
    for (const user of users) {
      try {
        const userRef = doc(firestore, 'users', user.id);
        await setDoc(userRef, {
          ...user,
          createdAt: Timestamp.fromDate(new Date(user.createdAt)),
          updatedAt: Timestamp.fromDate(new Date(user.updatedAt)),
        });
        console.log('Synced user:', user.id);
      } catch (error) {
        console.error('Failed to sync user:', user.id, error);
      }
    }
  }

  private async syncCoursesToFirestore(db: DatabaseInterface): Promise<void> {
    const courses = await db.getAllAsync<Course>('SELECT * FROM courses');
    console.log(`Syncing ${courses.length} courses to Firestore...`);
    
    for (const course of courses) {
      try {
        const courseRef = doc(firestore, 'courses', course.id);
        await setDoc(courseRef, {
          ...course,
          createdAt: Timestamp.fromDate(new Date(course.createdAt)),
          updatedAt: Timestamp.fromDate(new Date(course.updatedAt)),
        });
        console.log('Synced course:', course.id);
      } catch (error) {
        console.error('Failed to sync course:', course.id, error);
      }
    }
  }

  private async syncGroupsToFirestore(db: DatabaseInterface): Promise<void> {
    const groups = await db.getAllAsync<StudyGroup>('SELECT * FROM study_groups');
    console.log(`Syncing ${groups.length} groups to Firestore...`);
    
    for (const group of groups) {
      try {
        await this.syncGroupToFirestore(group);
      } catch (error) {
        console.error('Failed to sync group:', group.id, error);
      }
    }
  }

  private async syncMembershipsToFirestore(db: DatabaseInterface, userId: string): Promise<void> {
    const memberships = await db.getAllAsync<GroupMembership>(
      'SELECT * FROM group_memberships WHERE userId = ?',
      [userId]
    );
    console.log(`Syncing ${memberships.length} memberships to Firestore...`);
    
    for (const membership of memberships) {
      try {
        await this.syncMembershipToFirestore(membership);
      } catch (error) {
        console.error('Failed to sync membership:', membership.id, error);
      }
    }
  }

  private async syncMessagesToFirestore(db: DatabaseInterface, userId: string): Promise<void> {
    const userGroups = await db.getAllAsync<GroupMembership>(
      'SELECT * FROM group_memberships WHERE userId = ? AND isActive = 1',
      [userId]
    );
    
    let totalMessages = 0;
    for (const membership of userGroups) {
      const messages = await db.getAllAsync<Message>(
        'SELECT * FROM messages WHERE groupId = ?',
        [membership.groupId]
      );
      
      for (const message of messages) {
        try {
          await this.syncMessageToFirestore(message);
          totalMessages++;
        } catch (error) {
          console.error('Failed to sync message:', message.id, error);
        }
      }
    }
    
    console.log(`Synced ${totalMessages} messages to Firestore`);
  }
}
