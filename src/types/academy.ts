export type UserRole = 'student' | 'teacher';

export type WarModuleId = 'm1' | 'm2' | 'm3';

export interface ModuleAttemptInsights {
  checkCount: number;
  resetCount: number;
  firstTryCorrect: number;
  secondTryCorrect: number;
  thirdTryCorrect: number;
  overThreeTryCorrect: number;
  incorrectOrUnanswered: number;
  totalItems: number;
  firstAttemptScore: number;
  secondAttemptScore: number;
  thirdAttemptScore: number;
  attemptScore: number;
  maxAttemptScore: number;
  attemptPct: number;
}

export interface Module1State {
  roles: Record<string, string>;
  sigs: Record<string, string>;
  checked: boolean;
  score: number;
  total: 10;
  pct: number;
  stars: number;
  completed: boolean;
  updatedAt: string | null;
  insights: ModuleAttemptInsights;
}

export interface Module2State {
  placements: Record<string, 'upper' | 'lower'>;
  checked: boolean;
  score: number;
  total: 6;
  pct: number;
  stars: number;
  completed: boolean;
  updatedAt: string | null;
  insights: ModuleAttemptInsights;
}

export interface Module3State {
  slots: Array<string | null>;
  checked: boolean;
  score: number;
  total: 7;
  pct: number;
  stars: number;
  completed: boolean;
  updatedAt: string | null;
  insights: ModuleAttemptInsights;
}

export interface StudentProgressBundle {
  m1: Module1State;
  m2: Module2State;
  m3: Module3State;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface EnrolledClassInfo {
  classId: string;
  className: string;
  subject: string;
  joinCode: string;
  teacherName: string;
  teacherEmail: string;
  joinedAt: string;
}

export interface TeacherClassInfo {
  id: string;
  className: string;
  subject: string;
  joinCode: string;
  studentCount: number;
  createdAt: string;
}

export interface StudentDashboardRow {
  studentId: string;
  email: string;
  fullName: string;
  isSample: boolean;
  joinedAt: string;
  completionPct: number;
  completedCount: number;
  avgPct: number;
  attemptScore: number;
  maxAttemptScore: number;
  stars: number;
  certUnlocked: boolean;
  progress: StudentProgressBundle;
  lastActiveAt: string | null;
}

export interface ClassDashboardData {
  classInfo: TeacherClassInfo & { teacherName: string; teacherEmail: string };
  students: StudentDashboardRow[];
}

export interface AuthSessionPayload {
  token: string;
  user: UserProfile;
  enrolledClasses: EnrolledClassInfo[];
  teacherClasses: TeacherClassInfo[];
}
