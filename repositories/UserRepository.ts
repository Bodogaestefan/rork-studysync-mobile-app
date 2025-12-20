import { getDatabase } from '@/utils/database';
import { User, UserRole, AuthProvider } from '@/types';
import { generateUUID } from '@/utils/uuid';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { db as firestore, auth } from '@/utils/firebase';
import { 
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword
} from 'firebase/auth';

export class UserRepository {
  private static instance: UserRepository;
  
  static getInstance(): UserRepository {
    if (!UserRepository.instance) {
      UserRepository.instance = new UserRepository();
    }
    return UserRepository.instance;
  }
  
  async createUserWithFirebaseAuth(
    fullName: string,
    email: string,
    password: string,
    role: UserRole
  ): Promise<User> {
    const database = getDatabase();
    const now = new Date().toISOString();
    
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const firebaseUser = userCredential.user;
    
    const newUser: User = {
      id: firebaseUser.uid,
      fullName,
      email: email.toLowerCase(),
      role,
      photoUrl: null,
      createdAt: now,
      updatedAt: now,
      authProvider: AuthProvider.Email,
    };
    
    await database.runAsync(
      'INSERT INTO users (id, fullName, email, role, photoUrl, createdAt, updatedAt, authProvider) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [newUser.id, newUser.fullName, newUser.email, newUser.role, newUser.photoUrl, newUser.createdAt, newUser.updatedAt, newUser.authProvider]
    );
    
    const userRef = doc(firestore, 'users', newUser.id);
    await setDoc(userRef, {
      ...newUser,
      createdAt: Timestamp.fromDate(new Date(newUser.createdAt)),
      updatedAt: Timestamp.fromDate(new Date(newUser.updatedAt)),
    });
    console.log('User created in Firebase Auth and synced to Firestore:', newUser.id);
    
    return newUser;
  }

  async createUser(
    fullName: string,
    email: string | null,
    role: UserRole,
    authProvider: AuthProvider,
    isOnline: boolean
  ): Promise<User> {
    const database = getDatabase();
    const now = new Date().toISOString();
    const newUser: User = {
      id: generateUUID(),
      fullName,
      email: email ? email.toLowerCase() : null,
      role,
      photoUrl: null,
      createdAt: now,
      updatedAt: now,
      authProvider,
    };
    
    await database.runAsync(
      'INSERT INTO users (id, fullName, email, role, photoUrl, createdAt, updatedAt, authProvider) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [newUser.id, newUser.fullName, newUser.email, newUser.role, newUser.photoUrl, newUser.createdAt, newUser.updatedAt, newUser.authProvider]
    );
    
    if (isOnline) {
      try {
        const userRef = doc(firestore, 'users', newUser.id);
        await setDoc(userRef, {
          ...newUser,
          createdAt: Timestamp.fromDate(new Date(newUser.createdAt)),
          updatedAt: Timestamp.fromDate(new Date(newUser.updatedAt)),
        });
        console.log('User synced to Firestore:', newUser.id);
      } catch (error) {
        console.error('Failed to sync user to Firestore:', error);
      }
    }
    
    return newUser;
  }

  async signInWithFirebaseAuth(email: string, password: string): Promise<User | null> {
    const database = getDatabase();
    
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const firebaseUser = userCredential.user;
    
    let user = await this.getUserById(firebaseUser.uid);
    
    if (!user) {
      const now = new Date().toISOString();
      user = {
        id: firebaseUser.uid,
        fullName: firebaseUser.displayName || 'User',
        email: firebaseUser.email?.toLowerCase() || null,
        role: UserRole.Student,
        photoUrl: firebaseUser.photoURL,
        createdAt: now,
        updatedAt: now,
        authProvider: AuthProvider.Email,
      };
      
      await database.runAsync(
        'INSERT INTO users (id, fullName, email, role, photoUrl, createdAt, updatedAt, authProvider) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [user.id, user.fullName, user.email, user.role, user.photoUrl, user.createdAt, user.updatedAt, user.authProvider]
      );
    }
    
    return user;
  }
  
  async getUserById(id: string): Promise<User | null> {
    const database = getDatabase();
    const result = await database.getFirstAsync<User>(
      'SELECT * FROM users WHERE id = ?',
      [id]
    );
    return result;
  }
  
  async getUserByEmail(email: string): Promise<User | null> {
    const database = getDatabase();
    const result = await database.getFirstAsync<User>(
      'SELECT * FROM users WHERE email = ?',
      [email.toLowerCase()]
    );
    return result;
  }
  
  async getUserByEmailAndProvider(email: string, authProvider: AuthProvider): Promise<User | null> {
    const database = getDatabase();
    const result = await database.getFirstAsync<User>(
      'SELECT * FROM users WHERE email = ? AND authProvider = ?',
      [email.toLowerCase(), authProvider]
    );
    return result;
  }
  
  async updateUser(userId: string, updates: Partial<User>, isOnline: boolean): Promise<void> {
    const database = getDatabase();
    const now = new Date().toISOString();
    
    const user = await this.getUserById(userId);
    if (!user) return;
    
    const updatedUser = { ...user, ...updates, updatedAt: now };
    
    await database.runAsync(
      'UPDATE users SET fullName = ?, email = ?, photoUrl = ?, updatedAt = ? WHERE id = ?',
      [updatedUser.fullName, updatedUser.email, updatedUser.photoUrl, updatedUser.updatedAt, userId]
    );
    
    if (isOnline) {
      try {
        const userRef = doc(firestore, 'users', userId);
        await setDoc(userRef, {
          ...updatedUser,
          createdAt: Timestamp.fromDate(new Date(updatedUser.createdAt)),
          updatedAt: Timestamp.fromDate(new Date(updatedUser.updatedAt)),
        });
        console.log('User update synced to Firestore:', userId);
      } catch (error) {
        console.error('Failed to sync user update to Firestore:', error);
      }
    }
  }
}
