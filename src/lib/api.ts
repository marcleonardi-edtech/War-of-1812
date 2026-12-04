import type {
  AuthSessionPayload,
  ClassDashboardData,
  EnrolledClassInfo,
  StudentProgressBundle,
  TeacherClassInfo,
  UserRole,
  WarModuleId,
} from '../types/academy';

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function registerAccount(payload: {
  role: UserRole;
  email: string;
  fullName: string;
  password: string;
  joinCode?: string;
  className?: string;
  subject?: string;
}): Promise<AuthSessionPayload> {
  return requestJson<AuthSessionPayload>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginAccount(payload: {
  email: string;
  password: string;
  expectedRole?: UserRole;
}): Promise<AuthSessionPayload> {
  return requestJson<AuthSessionPayload>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function joinTeacherClass(
  token: string,
  joinCode: string
): Promise<{ enrolledClasses: EnrolledClassInfo[] }> {
  return requestJson<{ enrolledClasses: EnrolledClassInfo[] }>(
    '/api/classes/join',
    {
      method: 'POST',
      body: JSON.stringify({ joinCode }),
    },
    token
  );
}

export async function leaveTeacherClass(
  token: string,
  classId: string
): Promise<{ enrolledClasses: EnrolledClassInfo[] }> {
  return requestJson<{ enrolledClasses: EnrolledClassInfo[] }>(
    `/api/classes/leave/${encodeURIComponent(classId)}`,
    { method: 'DELETE' },
    token
  );
}

export async function fetchMyProgress(
  token: string
): Promise<{ progress: StudentProgressBundle }> {
  return requestJson<{ progress: StudentProgressBundle }>(
    '/api/progress',
    { method: 'GET' },
    token
  );
}

export async function saveWarModuleProgress(
  token: string,
  moduleId: WarModuleId,
  payload: {
    action: 'draft' | 'check' | 'reset';
    state?: Record<string, unknown>;
  }
): Promise<{ progress: StudentProgressBundle }> {
  return requestJson<{ progress: StudentProgressBundle }>(
    `/api/progress/${encodeURIComponent(moduleId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export async function createTeacherClass(
  token: string,
  payload: { className: string; subject: string }
): Promise<{ classes: TeacherClassInfo[]; createdClassId: string }> {
  return requestJson<{ classes: TeacherClassInfo[]; createdClassId: string }>(
    '/api/teacher/classes',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export async function regenerateTeacherCode(
  token: string,
  classId: string
): Promise<{ joinCode: string; classes: TeacherClassInfo[] }> {
  return requestJson<{ joinCode: string; classes: TeacherClassInfo[] }>(
    `/api/teacher/classes/${encodeURIComponent(classId)}/regenerate-code`,
    { method: 'POST' },
    token
  );
}

export async function fetchClassDashboard(
  token: string,
  classId: string
): Promise<ClassDashboardData> {
  return requestJson<ClassDashboardData>(
    `/api/teacher/classes/${encodeURIComponent(classId)}/dashboard`,
    { method: 'GET' },
    token
  );
}

export async function removeStudentFromClass(
  token: string,
  classId: string,
  studentId: string
): Promise<{ removed: boolean }> {
  return requestJson<{ removed: boolean }>(
    `/api/teacher/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}`,
    { method: 'DELETE' },
    token
  );
}

export async function resetStudentPassword(
  token: string,
  classId: string,
  studentId: string,
  newPassword: string
): Promise<{ updated: boolean; studentId: string; fullName: string; email: string }> {
  return requestJson<{ updated: boolean; studentId: string; fullName: string; email: string }>(
    `/api/teacher/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}/reset-password`,
    {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    },
    token
  );
}

export async function updateStudentName(
  token: string,
  classId: string,
  studentId: string,
  fullName: string
): Promise<{ updated: boolean; studentId: string; fullName: string }> {
  return requestJson<{ updated: boolean; studentId: string; fullName: string }>(
    `/api/teacher/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ fullName }),
    },
    token
  );
}

