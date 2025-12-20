import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Switch,
  Alert,
  Modal,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { GroupRepository } from '@/repositories/GroupRepository';
import { CourseRepository } from '@/repositories/CourseRepository';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '@/constants/theme';
import { X, ChevronDown, Users, MapPin } from 'lucide-react-native';
import { Course, GroupStatus, MembershipRole } from '@/types';

export default function CreateGroupScreen() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [capacity, setCapacity] = useState('10');
  const [locationHint, setLocationHint] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { user } = useAuth();
  const { isOnline } = useNetwork();
  const router = useRouter();
  const queryClient = useQueryClient();
  const groupRepo = GroupRepository.getInstance();
  const courseRepo = CourseRepository.getInstance();

  const { data: courses = [] } = useQuery({
    queryKey: ['courses'],
    queryFn: async () => {
      return await courseRepo.getAllCourses();
    },
  });

  const createGroupMutation = useMutation({
    mutationFn: async (groupData: {
      title: string;
      description: string;
      courseId: string;
      capacity: number;
      locationHint: string;
      isPublic: boolean;
    }) => {
      if (!user?.id) throw new Error('User not authenticated');
      
      const group = await groupRepo.createGroup(
        {
          courseId: groupData.courseId,
          title: groupData.title,
          description: groupData.description,
          createdBy: user.id,
          isPublic: groupData.isPublic,
          capacity: groupData.capacity,
          locationHint: groupData.locationHint || null,
          status: GroupStatus.Active,
        },
        isOnline
      );
      
      await groupRepo.joinGroup(group.id, user.id, isOnline, MembershipRole.Owner);
      
      return group.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      Alert.alert('Success', 'Study group created successfully!', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    },
    onError: (error) => {
      console.error('Error creating group:', error);
      Alert.alert('Error', 'Failed to create study group. Please try again.');
    },
  });

  function validateForm(): boolean {
    const newErrors: Record<string, string> = {};

    if (!title.trim()) {
      newErrors.title = 'Title is required';
    } else if (title.length < 3) {
      newErrors.title = 'Title must be at least 3 characters';
    }

    if (!description.trim()) {
      newErrors.description = 'Description is required';
    } else if (description.length < 10) {
      newErrors.description = 'Description must be at least 10 characters';
    }

    if (!selectedCourse) {
      newErrors.course = 'Course is required';
    }

    const capacityNum = parseInt(capacity);
    if (!capacity || isNaN(capacityNum) || capacityNum < 2) {
      newErrors.capacity = 'Capacity must be at least 2';
    } else if (capacityNum > 100) {
      newErrors.capacity = 'Capacity cannot exceed 100';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  function handleSubmit() {
    if (!validateForm() || !selectedCourse) {
      return;
    }

    createGroupMutation.mutate({
      title: title.trim(),
      description: description.trim(),
      courseId: selectedCourse.id,
      capacity: parseInt(capacity),
      locationHint: locationHint.trim(),
      isPublic,
    });
  }

  const isFormValid = title.trim() && description.trim() && selectedCourse && capacity;

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Create Study Group',
          headerStyle: { backgroundColor: Colors.background },
          headerTintColor: Colors.text,
          headerShadowVisible: false,
        }}
      />
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
          <View style={styles.section}>
            <Text style={styles.label}>Course *</Text>
            <TouchableOpacity
              style={[styles.courseSelector, errors.course && styles.inputError]}
              onPress={() => setShowCourseModal(true)}
            >
              <Text
                style={[
                  styles.courseSelectorText,
                  !selectedCourse && styles.courseSelectorPlaceholder,
                ]}
              >
                {selectedCourse ? `${selectedCourse.code} - ${selectedCourse.title}` : 'Select a course'}
              </Text>
              <ChevronDown size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
            {errors.course && <Text style={styles.errorText}>{errors.course}</Text>}
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Group Title *</Text>
            <TextInput
              style={[styles.input, errors.title && styles.inputError]}
              placeholder="e.g., CS101 Weekly Study Sessions"
              placeholderTextColor={Colors.textTertiary}
              value={title}
              onChangeText={(text) => {
                setTitle(text);
                if (errors.title) {
                  const newErrors = { ...errors };
                  delete newErrors.title;
                  setErrors(newErrors);
                }
              }}
              maxLength={100}
            />
            {errors.title && <Text style={styles.errorText}>{errors.title}</Text>}
            <Text style={styles.helperText}>{title.length}/100 characters</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Description *</Text>
            <TextInput
              style={[styles.textArea, errors.description && styles.inputError]}
              placeholder="What will your study group focus on? What should members expect?"
              placeholderTextColor={Colors.textTertiary}
              value={description}
              onChangeText={(text) => {
                setDescription(text);
                if (errors.description) {
                  const newErrors = { ...errors };
                  delete newErrors.description;
                  setErrors(newErrors);
                }
              }}
              multiline
              numberOfLines={4}
              maxLength={500}
              textAlignVertical="top"
            />
            {errors.description && <Text style={styles.errorText}>{errors.description}</Text>}
            <Text style={styles.helperText}>{description.length}/500 characters</Text>
          </View>

          <View style={styles.row}>
            <View style={[styles.section, styles.halfWidth]}>
              <Text style={styles.label}>Capacity *</Text>
              <View style={[styles.input, styles.inputWithIcon, errors.capacity && styles.inputError]}>
                <Users size={20} color={Colors.textSecondary} />
                <TextInput
                  style={styles.inputField}
                  placeholder="10"
                  placeholderTextColor={Colors.textTertiary}
                  value={capacity}
                  onChangeText={(text) => {
                    setCapacity(text.replace(/[^0-9]/g, ''));
                    if (errors.capacity) {
                      const newErrors = { ...errors };
                      delete newErrors.capacity;
                      setErrors(newErrors);
                    }
                  }}
                  keyboardType="number-pad"
                  maxLength={3}
                />
              </View>
              {errors.capacity && <Text style={styles.errorText}>{errors.capacity}</Text>}
            </View>

            <View style={[styles.section, styles.halfWidth]}>
              <Text style={styles.label}>Location Hint</Text>
              <View style={[styles.input, styles.inputWithIcon]}>
                <MapPin size={20} color={Colors.textSecondary} />
                <TextInput
                  style={styles.inputField}
                  placeholder="Library 3F"
                  placeholderTextColor={Colors.textTertiary}
                  value={locationHint}
                  onChangeText={setLocationHint}
                  maxLength={50}
                />
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.switchRow}>
              <View style={styles.switchLabel}>
                <Text style={styles.label}>Public Group</Text>
                <Text style={styles.helperText}>
                  {isPublic ? 'Anyone can discover and join' : 'Only invited members can join'}
                </Text>
              </View>
              <Switch
                value={isPublic}
                onValueChange={setIsPublic}
                trackColor={{ false: Colors.border, true: Colors.primaryLight }}
                thumbColor={isPublic ? Colors.primary : Colors.surface}
              />
            </View>
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.infoText}>
              You will be set as the owner of this group. As the owner, you can create sessions, manage
              members, and edit group settings.
            </Text>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.createButton, (!isFormValid || createGroupMutation.isPending) && styles.createButtonDisabled]}
            onPress={handleSubmit}
            disabled={!isFormValid || createGroupMutation.isPending}
          >
            <Text style={styles.createButtonText}>
              {createGroupMutation.isPending ? 'Creating...' : 'Create Group'}
            </Text>
          </TouchableOpacity>
        </View>

        <Modal visible={showCourseModal} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Select Course</Text>
                <TouchableOpacity onPress={() => setShowCourseModal(false)}>
                  <X size={24} color={Colors.text} />
                </TouchableOpacity>
              </View>

              <FlatList
                data={courses}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[
                      styles.courseItem,
                      selectedCourse?.id === item.id && styles.courseItemSelected,
                    ]}
                    onPress={() => {
                      setSelectedCourse(item);
                      setShowCourseModal(false);
                      if (errors.course) {
                        const newErrors = { ...errors };
                        delete newErrors.course;
                        setErrors(newErrors);
                      }
                    }}
                  >
                    <View>
                      <Text style={styles.courseCode}>{item.code}</Text>
                      <Text style={styles.courseTitle}>{item.title}</Text>
                      <Text style={styles.courseMeta}>
                        {item.term} • {item.ownerOrg}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
                contentContainerStyle={styles.courseList}
                ListEmptyComponent={
                  <View style={styles.emptyState}>
                    <Text style={styles.emptyText}>No courses available</Text>
                  </View>
                }
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </>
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
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 100,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  halfWidth: {
    flex: 1,
  },
  label: {
    ...Typography.bodySmall,
    fontWeight: '600' as const,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  input: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Typography.body,
    color: Colors.text,
    minHeight: 48,
  },
  inputWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  inputField: {
    flex: 1,
    ...Typography.body,
    color: Colors.text,
    padding: 0,
  },
  inputError: {
    borderColor: Colors.error,
  },
  textArea: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Typography.body,
    color: Colors.text,
    minHeight: 100,
  },
  courseSelector: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  courseSelectorText: {
    ...Typography.body,
    color: Colors.text,
    flex: 1,
  },
  courseSelectorPlaceholder: {
    color: Colors.textTertiary,
  },
  errorText: {
    ...Typography.caption,
    color: Colors.error,
    marginTop: Spacing.xs,
  },
  helperText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  switchLabel: {
    flex: 1,
    marginRight: Spacing.md,
  },
  infoBox: {
    backgroundColor: Colors.primaryLight,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  infoText: {
    ...Typography.bodySmall,
    color: Colors.primary,
    lineHeight: 20,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    padding: Spacing.lg,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.md,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelButtonText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  createButton: {
    flex: 1,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.sm,
  },
  createButtonDisabled: {
    backgroundColor: Colors.border,
  },
  createButtonText: {
    ...Typography.body,
    fontWeight: '600' as const,
    color: Colors.white,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    ...Typography.h3,
    color: Colors.text,
  },
  courseList: {
    padding: Spacing.md,
  },
  courseItem: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  courseItemSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  courseCode: {
    ...Typography.bodySmall,
    fontWeight: '600' as const,
    color: Colors.primary,
    marginBottom: 4,
  },
  courseTitle: {
    ...Typography.body,
    color: Colors.text,
    marginBottom: 4,
  },
  courseMeta: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
  },
  emptyText: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
});
