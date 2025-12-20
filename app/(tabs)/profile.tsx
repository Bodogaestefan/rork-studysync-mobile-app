import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { Colors, Typography, Spacing, BorderRadius } from '@/constants/theme';
import { LogOut, Shield, GraduationCap, Settings, FileText, Fingerprint, RefreshCw, BarChart3 } from 'lucide-react-native';
import { UserRole } from '@/types';
import { clearAllData } from '@/utils/database';
import { seedDemoCourses, seedDemoData } from '@/utils/seed';

export default function ProfileScreen() {
  const { user, logout, biometricsAvailable, biometricsEnabled, enableBiometrics } = useAuth();
  const router = useRouter();

  async function handleLogout() {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/login');
          },
        },
      ]
    );
  }

  async function handleResetDemoData() {
    if (!user) return;
    
    Alert.alert(
      'Reset Demo Data',
      'This will clear all data and reseed demo content. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            await clearAllData();
            await seedDemoCourses();
            await seedDemoData(user.id);
            Alert.alert('Success', 'Demo data has been reset');
          },
        },
      ]
    );
  }

  function toggleBiometrics() {
    if (!biometricsAvailable) {
      Alert.alert('Not Available', 'Biometric authentication is not available on this device');
      return;
    }
    
    Alert.alert(
      biometricsEnabled ? 'Disable Biometrics' : 'Enable Biometrics',
      biometricsEnabled 
        ? 'You will need to use your password to login'
        : 'Use Face ID or Fingerprint for faster login',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: biometricsEnabled ? 'Disable' : 'Enable',
          onPress: () => enableBiometrics(!biometricsEnabled),
        },
      ]
    );
  }

  const menuItems = [
    {
      id: 'statistics',
      title: 'Statistics',
      icon: BarChart3,
      onPress: () => router.push('/statistics' as any),
      visible: user?.role === UserRole.Moderator,
    },
    {
      id: 'checklist',
      title: 'Project Checklist',
      icon: FileText,
      onPress: () => router.push('/checklist' as any),
    },
    {
      id: 'settings',
      title: 'Settings',
      icon: Settings,
      onPress: () => Alert.alert('Settings', 'Settings screen coming soon'),
    },
    {
      id: 'biometrics',
      title: biometricsEnabled ? 'Disable Biometrics' : 'Enable Biometrics',
      icon: Fingerprint,
      onPress: toggleBiometrics,
      visible: biometricsAvailable,
    },
    {
      id: 'reset',
      title: 'Reset Demo Data',
      icon: RefreshCw,
      onPress: handleResetDemoData,
    },
    {
      id: 'logout',
      title: 'Logout',
      icon: LogOut,
      onPress: handleLogout,
      danger: true,
    },
  ];

  if (!user) return null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.profileInfo}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {user.fullName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.userInfo}>
              <Text style={styles.userName}>{user.fullName}</Text>
              {user.email && (
                <Text style={styles.userEmail}>{user.email}</Text>
              )}
            </View>
          </View>

          <View style={[
            styles.roleBadge,
            user.role === UserRole.Moderator ? styles.moderatorBadge : styles.studentBadge
          ]}>
            {user.role === UserRole.Moderator ? (
              <Shield size={16} color={Colors.white} />
            ) : (
              <GraduationCap size={16} color={Colors.white} />
            )}
            <Text style={styles.roleBadgeText}>{user.role}</Text>
          </View>
        </View>

        <FlatList
          data={menuItems.filter(item => item.visible !== false)}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.menuItem}
              onPress={item.onPress}
            >
              <View style={styles.menuItemLeft}>
                <View style={[styles.menuIcon, item.danger && styles.menuIconDanger]}>
                  <item.icon 
                    size={20} 
                    color={item.danger ? Colors.error : Colors.text} 
                  />
                </View>
                <Text style={[styles.menuItemText, item.danger && styles.menuItemTextDanger]}>
                  {item.title}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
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
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  profileInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  avatarText: {
    ...Typography.h2,
    color: Colors.white,
    fontWeight: '700' as const,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: 4,
  },
  userEmail: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    gap: Spacing.xs,
  },
  studentBadge: {
    backgroundColor: Colors.studentBadge,
  },
  moderatorBadge: {
    backgroundColor: Colors.moderatorBadge,
  },
  roleBadgeText: {
    ...Typography.bodySmall,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  listContent: {
    padding: Spacing.lg,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  menuIconDanger: {
    backgroundColor: Colors.errorLight,
  },
  menuItemText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  menuItemTextDanger: {
    color: Colors.error,
  },
});
