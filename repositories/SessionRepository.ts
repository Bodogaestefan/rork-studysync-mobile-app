import { getDatabase } from '@/utils/database';
import { StudySession, RSVP, RSVPStatus, DataSource } from '@/types';
import { generateUUID } from '@/utils/uuid';

export class SessionRepository {
  private static instance: SessionRepository;
  
  static getInstance(): SessionRepository {
    if (!SessionRepository.instance) {
      SessionRepository.instance = new SessionRepository();
    }
    return SessionRepository.instance;
  }
  
  async createSession(session: Omit<StudySession, 'id' | 'updatedAt'>): Promise<StudySession> {
    const database = getDatabase();
    const now = new Date().toISOString();
    const newSession: StudySession = {
      ...session,
      id: generateUUID(),
      updatedAt: now,
    };
    
    await database.runAsync(
      'INSERT INTO study_sessions (id, groupId, topic, startAt, endAt, locationType, locationValue, capacity, createdBy, notes, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [newSession.id, newSession.groupId, newSession.topic, newSession.startAt, newSession.endAt, newSession.locationType, newSession.locationValue, newSession.capacity, newSession.createdBy, newSession.notes, newSession.updatedAt]
    );
    
    return newSession;
  }
  
  async getSessionsByGroup(groupId: string): Promise<StudySession[]> {
    const database = getDatabase();
    return await database.getAllAsync<StudySession>(
      'SELECT * FROM study_sessions WHERE groupId = ? ORDER BY startAt ASC',
      [groupId]
    );
  }
  
  async updateRSVP(sessionId: string, userId: string, status: RSVPStatus): Promise<RSVP> {
    const database = getDatabase();
    const now = new Date().toISOString();
    
    const existing = await database.getFirstAsync<RSVP>(
      'SELECT * FROM rsvps WHERE sessionId = ? AND userId = ?',
      [sessionId, userId]
    );
    
    if (existing) {
      await database.runAsync(
        'UPDATE rsvps SET status = ?, updatedAt = ? WHERE id = ?',
        [status, now, existing.id]
      );
      return { ...existing, status, updatedAt: now };
    } else {
      const newRSVP: RSVP = {
        id: generateUUID(),
        sessionId,
        userId,
        status,
        updatedAt: now,
        source: DataSource.Online,
      };
      
      await database.runAsync(
        'INSERT INTO rsvps (id, sessionId, userId, status, updatedAt, source) VALUES (?, ?, ?, ?, ?, ?)',
        [newRSVP.id, newRSVP.sessionId, newRSVP.userId, newRSVP.status, newRSVP.updatedAt, newRSVP.source]
      );
      
      return newRSVP;
    }
  }
  
  async getRSVPCount(sessionId: string, status?: RSVPStatus): Promise<number> {
    const database = getDatabase();
    let query = 'SELECT COUNT(*) as count FROM rsvps WHERE sessionId = ?';
    const params: any[] = [sessionId];
    
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }
    
    const result = await database.getFirstAsync<{ count: number }>(query, params);
    return result?.count || 0;
  }
}
