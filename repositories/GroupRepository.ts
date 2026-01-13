import { getDatabase } from '@/utils/database';
import { StudyGroup, GroupMembership, GroupStatus, MembershipRole, OperationType } from '@/types';
import { generateUUID } from '@/utils/uuid';
import { SyncService } from '@/services/SyncService';

export class GroupRepository {
  private static instance: GroupRepository;
  
  static getInstance(): GroupRepository {
    if (!GroupRepository.instance) {
      GroupRepository.instance = new GroupRepository();
    }
    return GroupRepository.instance;
  }
  
  async createGroup(group: Omit<StudyGroup, 'id' | 'createdAt' | 'updatedAt'>, isOnline: boolean): Promise<StudyGroup> {
    const database = getDatabase();
    const syncService = SyncService.getInstance();
    const now = new Date().toISOString();
    const newGroup: StudyGroup = {
      ...group,
      id: generateUUID(),
      createdAt: now,
      updatedAt: now,
    };
    
    await database.runAsync(
      'INSERT INTO study_groups (id, courseId, title, description, createdBy, isPublic, capacity, locationHint, createdAt, updatedAt, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [newGroup.id, newGroup.courseId, newGroup.title, newGroup.description, newGroup.createdBy, newGroup.isPublic ? 1 : 0, newGroup.capacity, newGroup.locationHint, newGroup.createdAt, newGroup.updatedAt, newGroup.status]
    );
    
    await syncService.queueOperation(OperationType.CreateGroup, newGroup.id, newGroup);
    
    if (isOnline) {
      await syncService.syncPendingOperations();
    }
    
    return newGroup;
  }
  
  async getGroupById(id: string): Promise<StudyGroup | null> {
    const database = getDatabase();
    const result = await database.getFirstAsync<any>(
      'SELECT * FROM study_groups WHERE id = ?',
      [id]
    );
    
    if (!result) return null;
    
    return {
      ...result,
      isPublic: result.isPublic === 1,
    };
  }
  
  async getGroupsByCourse(courseId: string): Promise<StudyGroup[]> {
    const database = getDatabase();
    const results = await database.getAllAsync<any>(
      'SELECT * FROM study_groups WHERE courseId = ? AND status = ?',
      [courseId, GroupStatus.Active]
    );
    
    return results.map(row => ({
      ...row,
      isPublic: row.isPublic === 1,
    }));
  }
  
  async getUserGroups(userId: string): Promise<StudyGroup[]> {
    const database = getDatabase();
    const results = await database.getAllAsync<any>(
      `SELECT sg.* FROM study_groups sg
       INNER JOIN group_memberships gm ON sg.id = gm.groupId
       WHERE gm.userId = ? AND gm.isActive = 1`,
      [userId]
    );
    
    return results.map(row => ({
      ...row,
      isPublic: row.isPublic === 1,
    }));
  }
  
  async joinGroup(groupId: string, userId: string, isOnline: boolean, role: MembershipRole = MembershipRole.Member): Promise<GroupMembership> {
    const database = getDatabase();
    const now = new Date().toISOString();
    
    console.log('joinGroup called:', { groupId, userId, isOnline, role });
    
    const existing = await database.getFirstAsync<any>(
      'SELECT * FROM group_memberships WHERE groupId = ? AND userId = ?',
      [groupId, userId]
    );
    
    let membership: GroupMembership;
    
    if (existing) {
      if (existing.isActive === 1) {
        console.log('User is already a member of this group');
        return {
          id: existing.id,
          groupId: existing.groupId,
          userId: existing.userId,
          membershipRole: existing.membershipRole,
          joinedAt: existing.joinedAt,
          isActive: true,
        };
      }
      
      await database.runAsync(
        'UPDATE group_memberships SET isActive = 1, membershipRole = ? WHERE id = ?',
        [role, existing.id]
      );
      
      membership = {
        id: existing.id,
        groupId: existing.groupId,
        userId: existing.userId,
        membershipRole: role,
        joinedAt: existing.joinedAt,
        isActive: true,
      };
    } else {
      membership = {
        id: generateUUID(),
        groupId,
        userId,
        membershipRole: role,
        joinedAt: now,
        isActive: true,
      };
      
      await database.runAsync(
        'INSERT INTO group_memberships (id, groupId, userId, membershipRole, joinedAt, isActive) VALUES (?, ?, ?, ?, ?, ?)',
        [membership.id, membership.groupId, membership.userId, membership.membershipRole, membership.joinedAt, membership.isActive ? 1 : 0]
      );
    }
    
    console.log('Local join completed successfully:', membership);
    
    // Sync in background - never let sync errors affect local operation
    this.syncMembershipInBackground(membership, isOnline);
    
    return membership;
  }
  
  private async syncMembershipInBackground(membership: GroupMembership, isOnline: boolean): Promise<void> {
    try {
      const syncService = SyncService.getInstance();
      await syncService.queueOperation(OperationType.JoinGroup, membership.id, membership);
      
      if (isOnline) {
        await syncService.syncPendingOperations();
      }
    } catch (syncError) {
      console.error('Sync failed but local join succeeded:', syncError);
    }
  }
  
  async leaveGroup(groupId: string, userId: string): Promise<void> {
    const database = getDatabase();
    await database.runAsync(
      'UPDATE group_memberships SET isActive = 0 WHERE groupId = ? AND userId = ?',
      [groupId, userId]
    );
  }
  
  async updateGroupStatus(groupId: string, status: GroupStatus): Promise<void> {
    const database = getDatabase();
    const now = new Date().toISOString();
    await database.runAsync(
      'UPDATE study_groups SET status = ?, updatedAt = ? WHERE id = ?',
      [status, now, groupId]
    );
  }

  async deleteGroup(groupId: string, isOnline: boolean): Promise<void> {
    const database = getDatabase();
    
    console.log('deleteGroup called:', { groupId, isOnline });
    
    await database.runAsync(
      'UPDATE study_groups SET status = ? WHERE id = ?',
      [GroupStatus.Archived, groupId]
    );
    
    await database.runAsync(
      'UPDATE group_memberships SET isActive = 0 WHERE groupId = ?',
      [groupId]
    );
    
    console.log('Local delete completed successfully');
    
    // Sync in background
    this.syncDeleteInBackground(groupId, isOnline);
  }
  
  private async syncDeleteInBackground(groupId: string, isOnline: boolean): Promise<void> {
    try {
      const syncService = SyncService.getInstance();
      await syncService.queueOperation(OperationType.DeleteGroup, groupId, { groupId });
      
      if (isOnline) {
        await syncService.syncPendingOperations();
      }
    } catch (syncError) {
      console.error('Sync failed but local delete succeeded:', syncError);
    }
  }

  async removeMember(groupId: string, userId: string, isOnline: boolean): Promise<void> {
    const database = getDatabase();
    
    console.log('removeMember called:', { groupId, userId, isOnline });
    
    await database.runAsync(
      'UPDATE group_memberships SET isActive = 0 WHERE groupId = ? AND userId = ?',
      [groupId, userId]
    );
    
    console.log('Local member removal completed successfully');
    
    // Sync in background
    this.syncRemoveMemberInBackground(groupId, userId, isOnline);
  }
  
  private async syncRemoveMemberInBackground(groupId: string, userId: string, isOnline: boolean): Promise<void> {
    try {
      const syncService = SyncService.getInstance();
      await syncService.queueOperation(OperationType.RemoveMember, generateUUID(), { groupId, userId });
      
      if (isOnline) {
        await syncService.syncPendingOperations();
      }
    } catch (syncError) {
      console.error('Sync failed but local member removal succeeded:', syncError);
    }
  }

  async getGroupMemberships(groupId: string): Promise<GroupMembership[]> {
    const database = getDatabase();
    const results = await database.getAllAsync<any>(
      'SELECT * FROM group_memberships WHERE groupId = ? AND isActive = 1',
      [groupId]
    );
    
    return results.map(row => ({
      ...row,
      isActive: row.isActive === 1,
    }));
  }

  async checkMembership(groupId: string, userId: string): Promise<boolean> {
    const database = getDatabase();
    const result = await database.getFirstAsync<any>(
      'SELECT id FROM group_memberships WHERE groupId = ? AND userId = ? AND isActive = 1',
      [groupId, userId]
    );
    return !!result;
  }
}
