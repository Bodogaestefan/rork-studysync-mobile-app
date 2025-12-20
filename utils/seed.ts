import { getDatabase } from './database';
import { Course } from '@/types';
import { generateUUID } from './uuid';

export async function seedDemoCourses() {
  const db = getDatabase();
  
  const existingCourses = await db.getAllAsync<Course>('SELECT * FROM courses LIMIT 1');
  if (existingCourses.length > 0) {
    console.log('Demo courses already seeded');
    return;
  }
  
  const now = new Date().toISOString();
  const courses = [
    { id: generateUUID(), code: 'MATH101', title: 'Algebra I', term: 'Fall 2025', ownerOrg: 'Mathematics Dept' },
    { id: generateUUID(), code: 'MATH102', title: 'Algebra II', term: 'Fall 2025', ownerOrg: 'Mathematics Dept' },
    { id: generateUUID(), code: 'MATH150', title: 'Calculus', term: 'Fall 2025', ownerOrg: 'Mathematics Dept' },
    { id: generateUUID(), code: 'MATH201', title: 'Statistics', term: 'Fall 2025', ownerOrg: 'Mathematics Dept' },
    { id: generateUUID(), code: 'ENG101', title: 'English Composition', term: 'Fall 2025', ownerOrg: 'English Dept' },
    { id: generateUUID(), code: 'CS101', title: 'Computer Science', term: 'Fall 2025', ownerOrg: 'Computer Science Dept' },
    { id: generateUUID(), code: 'PHYS101', title: 'Physics', term: 'Fall 2025', ownerOrg: 'Physics Dept' },
    { id: generateUUID(), code: 'CHEM101', title: 'Chemistry', term: 'Fall 2025', ownerOrg: 'Chemistry Dept' },
    { id: generateUUID(), code: 'BIO101', title: 'Biology', term: 'Fall 2025', ownerOrg: 'Biology Dept' },
    { id: generateUUID(), code: 'HIST101', title: 'History', term: 'Fall 2025', ownerOrg: 'History Dept' },
  ];
  
  for (const course of courses) {
    await db.runAsync(
      'INSERT INTO courses (id, code, title, term, ownerOrg, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [course.id, course.code, course.title, course.term, course.ownerOrg, now, now]
    );
  }
  
  console.log('Demo courses seeded successfully');
}

export async function seedDemoData(userId: string) {
  const db = getDatabase();
  const now = new Date().toISOString();
  
  const courses = await db.getAllAsync<Course>('SELECT * FROM courses');
  if (courses.length === 0) {
    await seedDemoCourses();
  }
  
  const allCourses = await db.getAllAsync<Course>('SELECT * FROM courses');
  
  for (let i = 0; i < Math.min(3, allCourses.length); i++) {
    const course = allCourses[i];
    
    const groupId = generateUUID();
    await db.runAsync(
      `INSERT INTO study_groups (id, courseId, title, description, createdBy, isPublic, capacity, locationHint, createdAt, updatedAt, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [groupId, course.id, `${course.code} Study Group`, `Weekly study sessions for ${course.title}`, userId, 1, 10, 'Library 3F', now, now, 'Active']
    );
    
    const sessionId = generateUUID();
    const sessionStart = new Date();
    sessionStart.setDate(sessionStart.getDate() + (i + 1));
    sessionStart.setHours(14, 0, 0, 0);
    const sessionEnd = new Date(sessionStart);
    sessionEnd.setHours(16, 0, 0, 0);
    
    await db.runAsync(
      `INSERT INTO study_sessions (id, groupId, topic, startAt, endAt, locationType, locationValue, capacity, createdBy, notes, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [sessionId, groupId, `Chapter ${i + 1} Review`, sessionStart.toISOString(), sessionEnd.toISOString(), 'InPerson', 'Library Room 301', 10, userId, 'Bring your notes and questions!', now]
    );
  }
  
  console.log('Demo data seeded successfully');
}
