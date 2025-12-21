import createContextHook from '@nkzw/create-context-hook';
import { useState, useEffect } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';
import { User, UserRole, AuthProvider as AuthProviderEnum, GroupMembership } from '@/types';
import { 
  saveAuthToken, 
  getAuthToken, 
  deleteAuthToken, 
  saveBiometricEnabled, 
  getBiometricEnabled,
  saveUserCredentials,
  getUserCredentials
} from '@/utils/secureStorage';
import { getDatabase } from '@/utils/database';
import { UserRepository } from '@/repositories/UserRepository';
import { SyncService } from '@/services/SyncService';
export const [AuthProvider, useAuth] = createContextHook(() => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const userRepo = UserRepository.getInstance();
  const syncService = SyncService.getInstance();
  
  useEffect(() => {
    checkBiometrics();
    restoreSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  
  async function checkBiometrics() {
    if (Platform.OS === 'web') {
      setBiometricsAvailable(false);
      return;
    }
    const compatible = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync();
    
    const hasBiometrics = supportedTypes.includes(
      LocalAuthentication.AuthenticationType.FINGERPRINT
    ) || supportedTypes.includes(
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION
    ) || supportedTypes.includes(
      LocalAuthentication.AuthenticationType.IRIS
    );
    
    setBiometricsAvailable(compatible && enrolled && hasBiometrics);
    if (compatible && enrolled && hasBiometrics) {
      const enabled = await getBiometricEnabled();
      setBiometricsEnabled(enabled);
    }
  }
  
  async function restoreSession() {
    try {
      await syncService.clearCorruptedOperations();
      
      const token = await getAuthToken();
      if (token) {
        const db = getDatabase();
        const users = await db.getAllAsync<User>('SELECT * FROM users WHERE id = ?', [token]);
        if (users.length > 0) {
          setUser(users[0]);
          
          // Filter active group memberships
          const activeMemberships = await db.getAllAsync<GroupMembership>(
            'SELECT * FROM group_memberships WHERE userId = ? AND isActive = 1',
            [users[0].id]
          );
          
          if (isOnline) {
            await syncService.syncPendingOperations();
            await syncService.pullFromFirestore(users[0].id);
            syncService.setupRealtimeListeners(users[0].id);
          }
        }
      }
    } catch (error) {
      console.error('Failed to restore session:', error);
    } finally {
      setIsLoading(false);
    }
  }
  
  async function login(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      if (isOnline) {
        const user = await userRepo.signInWithFirebaseAuth(email, password);
        if (!user) {
          return { success: false, error: 'Invalid email or password' };
        }
        await saveAuthToken(user.id);
        await saveUserCredentials(email, password);
        setUser(user);
        
        await syncService.pullFromFirestore(user.id);
        syncService.setupRealtimeListeners(user.id);
        
        return { success: true };
      } else {
        const db = getDatabase();
        const users = await db.getAllAsync<User>('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
        
        if (users.length === 0) {
          return { success: false, error: 'Invalid email or password' };
        }
        
        await saveAuthToken(users[0].id);
        await saveUserCredentials(email, password);
        setUser(users[0]);
        
        // Filter active group memberships
        const activeMemberships = await db.getAllAsync<GroupMembership>(
          'SELECT * FROM group_memberships WHERE userId = ? AND isActive = 1',
          [users[0].id]
        );
        
        return { success: true };
      }
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, error: 'An error occurred during login' };
    }
  }
  
  async function signup(fullName: string, email: string, password: string, role: UserRole): Promise<{ success: boolean; error?: string }> {
    if (!isOnline) {
      return { success: false, error: 'Signup requires internet connection' };
    }
    
    try {
      const newUser = await userRepo.createUserWithFirebaseAuth(fullName, email, password, role);
      
      await saveAuthToken(newUser.id);
      await saveUserCredentials(email, password);
      setUser(newUser);
      
      await syncService.pullFromFirestore(newUser.id);
      await syncService.syncAllLocalDataToFirestore(newUser.id);
      syncService.setupRealtimeListeners(newUser.id);
      
      return { success: true };
    } catch (error: any) {
      console.error('Signup error:', error);
      if (error.code === 'auth/email-already-in-use') {
        return { success: false, error: 'Email already registered' };
      }
      return { success: false, error: 'An error occurred during signup' };
    }
  }
  
  async function loginWithProvider(provider: 'google' | 'apple' | 'anonymous'): Promise<{ success: boolean; error?: string }> {
    if (!isOnline) {
      return { success: false, error: 'Provider login requires internet connection' };
    }
    
    try {
      let authProviderEnum: AuthProviderEnum;
      let fullName: string;
      let email: string | null;
      
      if (provider === 'anonymous') {
        authProviderEnum = AuthProviderEnum.Anonymous;
        fullName = 'Guest User';
        email = null;
      } else if (provider === 'google') {
        authProviderEnum = AuthProviderEnum.Google;
        fullName = 'Google User';
        email = 'user@gmail.com';
      } else {
        authProviderEnum = AuthProviderEnum.Apple;
        fullName = 'Apple User';
        email = 'user@icloud.com';
      }
      
      let newUser: User | null = null;
      if (email) {
        newUser = await userRepo.getUserByEmailAndProvider(email, authProviderEnum);
      }
      
      if (!newUser) {
        newUser = await userRepo.createUser(fullName, email, UserRole.Student, authProviderEnum, isOnline);
      }
      
      await saveAuthToken(newUser.id);
      setUser(newUser);
      
      if (isOnline) {
        await syncService.pullFromFirestore(newUser.id);
        syncService.setupRealtimeListeners(newUser.id);
      }
      
      return { success: true };
    } catch (error) {
      console.error('Provider login error:', error);
      return { success: false, error: 'An error occurred during provider login' };
    }
  }
  
  async function loginWithBiometrics(): Promise<{ success: boolean; error?: string }> {
    if (!biometricsAvailable || !biometricsEnabled) {
      return { success: false, error: 'Biometrics not available' };
    }
    
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate to login',
        fallbackLabel: 'Use password',
        disableDeviceFallback: false,
        cancelLabel: 'Cancel',
      });
      
      if (result.success) {
        const credentials = await getUserCredentials();
        if (credentials) {
          return await login(credentials.email, credentials.passwordHash);
        }
        return { success: false, error: 'No saved credentials' };
      }
      
      return { success: false, error: 'Biometric authentication failed' };
    } catch (error) {
      console.error('Biometric login error:', error);
      return { success: false, error: 'An error occurred during biometric login' };
    }
  }
  
  async function enableBiometrics(enable: boolean) {
    await saveBiometricEnabled(enable);
    setBiometricsEnabled(enable);
  }
  
  async function logout() {
    await deleteAuthToken();
    setUser(null);
  }
  
  async function updateUserProfile(updates: Partial<User>) {
    if (!user) return;
    
    try {
      await userRepo.updateUser(user.id, updates, isOnline);
      const updatedUser = await userRepo.getUserById(user.id);
      if (updatedUser) {
        setUser(updatedUser);
      }
    } catch (error) {
      console.error('Update profile error:', error);
    }
  }
  
  function setOnlineStatus(online: boolean) {
    setIsOnline(online);
    if (online && user) {
      syncService.syncPendingOperations().catch(err => 
        console.error('Failed to sync pending operations:', err)
      );
      // Ensure user exists before syncing
      if (user) {
        syncService.syncAllLocalDataToFirestore(user.id).catch(err =>
          console.error('Failed to sync all local data to Firestore:', err)
        );
      } else {
        console.error('User is not defined. Cannot sync local data to Firestore.');
      }
      syncService.pullFromFirestore(user.id).catch(err => 
        console.error('Failed to pull from Firestore:', err)
      );
      syncService.setupRealtimeListeners(user.id);
    } else if (!online) {
      syncService.clearListeners();
    }
  }
  
  return {
    user,
    isLoading,
    biometricsAvailable,
    biometricsEnabled,
    isOnline,
    login,
    signup,
    loginWithProvider,
    loginWithBiometrics,
    enableBiometrics, // Updated to reference the function instead of a boolean expression
    logout: async () => {
      await deleteAuthToken();
      setUser(null);
      syncService.clearListeners();
    },
    updateUserProfile,
    setOnlineStatus,
  };
});
