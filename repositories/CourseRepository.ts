import { getDatabase } from '@/utils/database';
import { Course } from '@/types';
import { generateUUID } from '@/utils/uuid';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { db as firestore } from '@/utils/firebase';

export class CourseRepository {
  private static instance: CourseRepository;
  
  static getInstance(): CourseRepository {
    if (!CourseRepository.instance) {
      CourseRepository.instance = new CourseRepository();
    }
    return CourseRepository.instance;
  }
  
  async createCourse(course: Omit<Course, 'id' | 'createdAt' | 'updatedAt'>, isOnline: boolean): Promise<Course> {
    const database = getDatabase();
    const now = new Date().toISOString();
    const newCourse: Course = {
      ...course,
      id: generateUUID(),
      createdAt: now,
      updatedAt: now,
    };
    
    await database.runAsync(
      'INSERT INTO courses (id, code, title, term, ownerOrg, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [newCourse.id, newCourse.code, newCourse.title, newCourse.term, newCourse.ownerOrg, newCourse.createdAt, newCourse.updatedAt]
    );
    
    if (isOnline) {
      try {
        const courseRef = doc(firestore, 'courses', newCourse.id);
        await setDoc(courseRef, {
          ...newCourse,
          createdAt: Timestamp.fromDate(new Date(newCourse.createdAt)),
          updatedAt: Timestamp.fromDate(new Date(newCourse.updatedAt)),
        });
        console.log('Course synced to Firestore:', newCourse.id);
      } catch (error) {
        console.error('Failed to sync course to Firestore:', error);
      }
    }
    
    return newCourse;
  }
  
  async getCourseById(id: string): Promise<Course | null> {
    const database = getDatabase();
    const result = await database.getFirstAsync<Course>(
      'SELECT * FROM courses WHERE id = ?',
      [id]
    );
    return result;
  }
  
  async getAllCourses(): Promise<Course[]> {
    const database = getDatabase();
    const results = await database.getAllAsync<Course>(
      'SELECT * FROM courses ORDER BY code ASC'
    );
    return results;
  }
  
  async searchCourses(searchTerm: string): Promise<Course[]> {
    const database = getDatabase();
    const results = await database.getAllAsync<Course>(
      'SELECT * FROM courses WHERE code LIKE ? OR title LIKE ? ORDER BY code ASC',
      [`%${searchTerm}%`, `%${searchTerm}%`]
    );
    return results;
  }
  
  async getCoursesByTerm(term: string): Promise<Course[]> {
    const database = getDatabase();
    const results = await database.getAllAsync<Course>(
      'SELECT * FROM courses WHERE term = ? ORDER BY code ASC',
      [term]
    );
    return results;
  }
}
