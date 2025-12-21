export enum UserRole {
  Student = 'Student',
  Moderator = 'Moderator',
}

export enum AuthProvider {
  Email = 'Email',
  Google = 'Google',
  Apple = 'Apple',
  Anonymous = 'Anonymous',
}

export enum GroupStatus {
  Active = 'Active',
  Locked = 'Locked',
  Archived = 'Archived',
}

export enum LocationType {
  InPerson = 'InPerson',
  Online = 'Online',
}

export enum MembershipRole {
  Owner = 'Owner',
  Member = 'Member',
}

export enum RSVPStatus {
  Accepted = 'Accepted',
  Declined = 'Declined',
  Maybe = 'Maybe',
}

export enum OperationType {
  CreateGroup = 'CreateGroup',
  UpdateGroup = 'UpdateGroup',
  CreateSession = 'CreateSession',
  UpdateSession = 'UpdateSession',
  RSVPChange = 'RSVPChange',
  SendMessage = 'SendMessage',
  DeleteMessage = 'DeleteMessage',
  LockGroup = 'LockGroup',
  JoinGroup = 'JoinGroup',
  LeaveGroup = 'LeaveGroup',
  DeleteGroup = 'DeleteGroup',
  RemoveMember = 'RemoveMember',
}

export enum OperationStatus {
  Pending = 'Pending',
  InFlight = 'InFlight',
  Failed = 'Failed',
  Done = 'Done',
}

export enum DataSource {
  Online = 'Online',
  OfflineQueued = 'OfflineQueued',
}

export interface User {
  id: string;
  fullName: string;
  email: string | null;
  role: UserRole;
  photoUrl: string | null;
  createdAt: string;
  updatedAt: string;
  authProvider: AuthProvider;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  term: string;
  ownerOrg: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyGroup {
  id: string;
  courseId: string;
  title: string;
  description: string;
  createdBy: string;
  isPublic: boolean;
  capacity: number;
  locationHint: string | null;
  createdAt: string;
  updatedAt: string;
  status: GroupStatus;
}

export interface StudySession {
  id: string;
  groupId: string;
  topic: string;
  startAt: string;
  endAt: string;
  locationType: LocationType;
  locationValue: string;
  capacity: number;
  createdBy: string;
  notes: string | null;
  updatedAt: string;
}

export interface GroupMembership {
  id: string;
  groupId: string;
  userId: string;
  membershipRole: MembershipRole;
  joinedAt: string;
  isActive: boolean;
}

export interface RSVP {
  id: string;
  sessionId: string;
  userId: string;
  status: RSVPStatus;
  updatedAt: string;
  source: DataSource;
}

export interface Message {
  id: string;
  groupId: string;
  authorId: string;
  userId?: string; // Added optional userId property
  text: string;
  sentAt: string;
  isFlagged: boolean;
  content?: string; // Added optional content property
}

export interface PendingOperation {
  id: string;
  type: OperationType;
  entityId: string;
  payloadJson: string;
  createdAt: string;
  status: OperationStatus;
  retryCount: number;
  lastError: string | null;
}

export interface UserCourse {
  id: string;
  userId: string;
  courseId: string;
  addedAt: string;
}

export interface SessionRating {
  id: string;
  sessionId: string;
  userId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}
