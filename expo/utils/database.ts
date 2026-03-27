import { Platform } from 'react-native';

export interface DatabaseInterface {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params?: any[]): Promise<{ changes: number; lastInsertRowId: number }>;
  getFirstAsync<T>(source: string, params?: any[]): Promise<T | null>;
  getAllAsync<T>(source: string, params?: any[]): Promise<T[]>;
}

let SQLiteModule: any = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SQLiteModule = require('expo-sqlite');
}

let db: DatabaseInterface | null = null;

class SQLiteDatabaseWrapper implements DatabaseInterface {
  private db: any;

  constructor(db: any) {
    this.db = db;
  }

  async execAsync(source: string): Promise<void> {
    return await this.db.execAsync(source);
  }

  async runAsync(source: string, params: any[] = []): Promise<{ changes: number; lastInsertRowId: number }> {
    return await this.db.runAsync(source, ...params);
  }

  async getFirstAsync<T>(source: string, params: any[] = []): Promise<T | null> {
    return await this.db.getFirstAsync(source, ...params);
  }

  async getAllAsync<T>(source: string, params: any[] = []): Promise<T[]> {
    return await this.db.getAllAsync(source, ...params);
  }
}

export async function initDatabase() {
  if (db) return db;
  
  if (Platform.OS === 'web') {
    console.log('Database not available on web - using in-memory mock');
    db = { 
      execAsync: async () => {}, 
      runAsync: async () => ({ changes: 0, lastInsertRowId: 0 }), 
      getFirstAsync: async <T>() => null as T | null, 
      getAllAsync: async <T>() => [] as T[] 
    };
    return db;
  }
  
  const rawDb = await SQLiteModule.openDatabaseAsync('studysync.db');
  
  if (!rawDb) {
    throw new Error('Failed to open database');
  }
  
  // Wrap the raw database to handle parameter spreading
  db = new SQLiteDatabaseWrapper(rawDb);
  
  await db.execAsync(`
    PRAGMA foreign_keys = ON;
    
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      fullName TEXT NOT NULL,
      email TEXT,
      role TEXT NOT NULL,
      photoUrl TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      authProvider TEXT NOT NULL
    );
    
    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      term TEXT NOT NULL,
      ownerOrg TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_courses_code ON courses(code);
    
    CREATE TABLE IF NOT EXISTS study_groups (
      id TEXT PRIMARY KEY,
      courseId TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      createdBy TEXT NOT NULL,
      isPublic INTEGER NOT NULL,
      capacity INTEGER NOT NULL,
      locationHint TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      status TEXT NOT NULL,
      FOREIGN KEY (courseId) REFERENCES courses(id),
      FOREIGN KEY (createdBy) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_groups_course ON study_groups(courseId);
    CREATE INDEX IF NOT EXISTS idx_groups_status ON study_groups(status);
    
    CREATE TABLE IF NOT EXISTS study_sessions (
      id TEXT PRIMARY KEY,
      groupId TEXT NOT NULL,
      topic TEXT NOT NULL,
      startAt TEXT NOT NULL,
      endAt TEXT NOT NULL,
      locationType TEXT NOT NULL,
      locationValue TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      createdBy TEXT NOT NULL,
      notes TEXT,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (groupId) REFERENCES study_groups(id),
      FOREIGN KEY (createdBy) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_group ON study_sessions(groupId);
    CREATE INDEX IF NOT EXISTS idx_sessions_start ON study_sessions(startAt);
    
    CREATE TABLE IF NOT EXISTS group_memberships (
      id TEXT PRIMARY KEY,
      groupId TEXT NOT NULL,
      userId TEXT NOT NULL,
      membershipRole TEXT NOT NULL,
      joinedAt TEXT NOT NULL,
      isActive INTEGER NOT NULL,
      FOREIGN KEY (groupId) REFERENCES study_groups(id),
      FOREIGN KEY (userId) REFERENCES users(id),
      UNIQUE(groupId, userId)
    );
    CREATE INDEX IF NOT EXISTS idx_memberships_user ON group_memberships(userId);
    CREATE INDEX IF NOT EXISTS idx_memberships_group ON group_memberships(groupId);
    
    CREATE TABLE IF NOT EXISTS rsvps (
      id TEXT PRIMARY KEY,
      sessionId TEXT NOT NULL,
      userId TEXT NOT NULL,
      status TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      source TEXT NOT NULL,
      FOREIGN KEY (sessionId) REFERENCES study_sessions(id),
      FOREIGN KEY (userId) REFERENCES users(id),
      UNIQUE(sessionId, userId)
    );
    CREATE INDEX IF NOT EXISTS idx_rsvps_session ON rsvps(sessionId);
    CREATE INDEX IF NOT EXISTS idx_rsvps_user ON rsvps(userId);
    
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      groupId TEXT NOT NULL,
      authorId TEXT NOT NULL,
      text TEXT NOT NULL,
      sentAt TEXT NOT NULL,
      isFlagged INTEGER NOT NULL,
      FOREIGN KEY (groupId) REFERENCES study_groups(id),
      FOREIGN KEY (authorId) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_messages_group ON messages(groupId);
    CREATE INDEX IF NOT EXISTS idx_messages_sent ON messages(sentAt);
    
    CREATE TABLE IF NOT EXISTS pending_operations (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      entityId TEXT NOT NULL,
      payloadJson TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      status TEXT NOT NULL,
      retryCount INTEGER NOT NULL,
      lastError TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_operations_status ON pending_operations(status);
    
    CREATE TABLE IF NOT EXISTS user_courses (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      courseId TEXT NOT NULL,
      addedAt TEXT NOT NULL,
      FOREIGN KEY (userId) REFERENCES users(id),
      FOREIGN KEY (courseId) REFERENCES courses(id),
      UNIQUE(userId, courseId)
    );
    CREATE INDEX IF NOT EXISTS idx_user_courses_user ON user_courses(userId);
    
    CREATE TABLE IF NOT EXISTS session_ratings (
      id TEXT PRIMARY KEY,
      sessionId TEXT NOT NULL,
      userId TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (sessionId) REFERENCES study_sessions(id),
      FOREIGN KEY (userId) REFERENCES users(id),
      UNIQUE(sessionId, userId)
    );
  `);
  
  console.log('Database initialized successfully');
  return db;
}

export function getDatabase(): DatabaseInterface {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

export async function clearAllData() {
  const database = getDatabase();
  await database.execAsync(`
    DELETE FROM session_ratings;
    DELETE FROM user_courses;
    DELETE FROM pending_operations;
    DELETE FROM messages;
    DELETE FROM rsvps;
    DELETE FROM group_memberships;
    DELETE FROM study_sessions;
    DELETE FROM study_groups;
    DELETE FROM courses;
    DELETE FROM users;
  `);
  console.log('All data cleared');
}
