import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { BATTLES, PERSONALITIES, TIMELINE_EVENTS } from './src/data/war1812.ts';
import type {
  EnrolledClassInfo,
  Module1State,
  Module2State,
  Module3State,
  ModuleAttemptInsights,
  StudentDashboardRow,
  StudentProgressBundle,
  TeacherClassInfo,
  UserProfile,
  UserRole,
  WarModuleId,
} from './src/types/academy.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const STUDENT_EMAIL_REGEX =
  /^[a-z0-9]+(?:[._-][a-z0-9]+)*\.[a-z0-9]+(?:[._-][a-z0-9]+)*@mytools2go\.ca$/i;
const GENERAL_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const PERSONALITY_IDS = new Set(PERSONALITIES.map((p) => p.id));
const BATTLE_THEATERS = new Map(BATTLES.map((b) => [b.id, b.theater]));
const TIMELINE_ORDER = new Map(TIMELINE_EVENTS.map((e) => [e.id, e.order]));

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.resolve(dataDir, 'war1812.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('student', 'teacher')),
    password_hash TEXT NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    class_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    join_code TEXT UNIQUE NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS enrollments (
    id TEXT PRIMARY KEY,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TEXT NOT NULL,
    UNIQUE(class_id, student_id)
  );

  CREATE TABLE IF NOT EXISTS war1812_progress (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    module_id TEXT NOT NULL CHECK(module_id IN ('m1', 'm2', 'm3')),
    state_json TEXT NOT NULL,
    telemetry_json TEXT NOT NULL DEFAULT '{}',
    checked INTEGER NOT NULL DEFAULT 0,
    score INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    pct INTEGER NOT NULL DEFAULT 0,
    stars INTEGER NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    UNIQUE(student_id, module_id)
  );
`);

const progressColumns = db
  .prepare('PRAGMA table_info(war1812_progress)')
  .all() as Array<{ name: string }>;
if (!progressColumns.some((col) => col.name === 'telemetry_json')) {
  db.exec(
    "ALTER TABLE war1812_progress ADD COLUMN telemetry_json TEXT NOT NULL DEFAULT '{}'"
  );
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

interface TokenClaims {
  sub: string;
  role: UserRole;
  exp: number;
}

function signToken(userId: string, role: UserRole): string {
  const claims: TokenClaims = {
    sub: userId,
    role,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): TokenClaims | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as TokenClaims;
    if (!decoded.sub || (decoded.role !== 'student' && decoded.role !== 'teacher')) {
      return null;
    }
    if (typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function computeStarsFromAttemptPct(attemptPct: number): number {
  if (attemptPct >= 90) return 3;
  if (attemptPct >= 65) return 2;
  if (attemptPct >= 33) return 1;
  return 0;
}

function generateUniqueJoinCode(): string {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const bytes = crypto.randomBytes(4);
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length];
    }
    const candidate = `1812-${suffix}`;
    const existing = db
      .prepare('SELECT id FROM classes WHERE join_code = ?')
      .get(candidate) as { id: string } | undefined;
    if (!existing) {
      return candidate;
    }
  }
  return `1812-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function deriveNameFromStudentEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  return local
    .split('.')
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase())
    .join(' ');
}

interface ItemAttemptStat {
  attempts: number;
  firstCorrectAttempt: number | null;
  lastCorrect: boolean;
}

interface StoredModuleTelemetry {
  checkCount: number;
  resetCount: number;
  itemStats: Record<string, ItemAttemptStat>;
}

function createEmptyInsights(totalItems: number): ModuleAttemptInsights {
  return {
    checkCount: 0,
    resetCount: 0,
    firstTryCorrect: 0,
    secondTryCorrect: 0,
    thirdTryCorrect: 0,
    overThreeTryCorrect: 0,
    incorrectOrUnanswered: totalItems,
    totalItems,
    firstAttemptScore: 0,
    secondAttemptScore: 0,
    thirdAttemptScore: 0,
    attemptScore: 0,
    maxAttemptScore: totalItems * 3,
    attemptPct: 0,
  };
}

function parseStoredTelemetry(rawJson: string | null | undefined): StoredModuleTelemetry {
  if (!rawJson) {
    return { checkCount: 0, resetCount: 0, itemStats: {} };
  }
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const rawStats =
      typeof parsed.itemStats === 'object' && parsed.itemStats !== null
        ? (parsed.itemStats as Record<string, unknown>)
        : {};
    const itemStats: Record<string, ItemAttemptStat> = {};
    for (const [k, v] of Object.entries(rawStats)) {
      if (typeof v === 'object' && v !== null) {
        const entry = v as Record<string, unknown>;
        const attempts =
          typeof entry.attempts === 'number' && Number.isFinite(entry.attempts)
            ? Math.max(0, Math.floor(entry.attempts))
            : 0;
        const firstCorrectAttempt =
          typeof entry.firstCorrectAttempt === 'number' &&
          Number.isFinite(entry.firstCorrectAttempt)
            ? Math.max(1, Math.floor(entry.firstCorrectAttempt))
            : null;
        itemStats[k] = {
          attempts,
          firstCorrectAttempt,
          lastCorrect: Boolean(entry.lastCorrect),
        };
      }
    }
    return {
      checkCount:
        typeof parsed.checkCount === 'number' && Number.isFinite(parsed.checkCount)
          ? Math.max(0, Math.floor(parsed.checkCount))
          : 0,
      resetCount:
        typeof parsed.resetCount === 'number' && Number.isFinite(parsed.resetCount)
          ? Math.max(0, Math.floor(parsed.resetCount))
          : 0,
      itemStats,
    };
  } catch {
    return { checkCount: 0, resetCount: 0, itemStats: {} };
  }
}

function getModuleItemKeys(moduleId: WarModuleId): string[] {
  if (moduleId === 'm1') {
    return [
      ...PERSONALITIES.map((p) => `role:${p.id}`),
      ...PERSONALITIES.map((p) => `sig:${p.id}`),
    ];
  }
  if (moduleId === 'm2') {
    return BATTLES.map((b) => `battle:${b.id}`);
  }
  return TIMELINE_EVENTS.map((_, idx) => `slot:${idx}`);
}

function computeInsightsFromTelemetry(
  moduleId: WarModuleId,
  telemetry: StoredModuleTelemetry,
  checked: boolean
): ModuleAttemptInsights {
  const keys = getModuleItemKeys(moduleId);
  const totalItems = keys.length;
  let firstTryCorrect = 0;
  let secondTryCorrect = 0;
  let thirdTryCorrect = 0;
  let overThreeTryCorrect = 0;

  if (checked) {
    for (const key of keys) {
      const stat = telemetry.itemStats[key];
      if (!stat || !stat.lastCorrect || stat.firstCorrectAttempt === null) {
        continue;
      }
      if (stat.firstCorrectAttempt === 1) {
        firstTryCorrect += 1;
      } else if (stat.firstCorrectAttempt === 2) {
        secondTryCorrect += 1;
      } else if (stat.firstCorrectAttempt === 3) {
        thirdTryCorrect += 1;
      } else {
        overThreeTryCorrect += 1;
      }
    }
  }

  const solvedCount =
    firstTryCorrect + secondTryCorrect + thirdTryCorrect + overThreeTryCorrect;
  const firstAttemptScore = firstTryCorrect * 3;
  const secondAttemptScore = secondTryCorrect * 2;
  const thirdAttemptScore = thirdTryCorrect * 1;
  const attemptScore = firstAttemptScore + secondAttemptScore + thirdAttemptScore;
  const maxAttemptScore = totalItems * 3;
  const attemptPct =
    maxAttemptScore > 0 ? Math.round((attemptScore / maxAttemptScore) * 100) : 0;

  return {
    checkCount: telemetry.checkCount,
    resetCount: telemetry.resetCount,
    firstTryCorrect,
    secondTryCorrect,
    thirdTryCorrect,
    overThreeTryCorrect,
    incorrectOrUnanswered: Math.max(0, totalItems - solvedCount),
    totalItems,
    firstAttemptScore,
    secondAttemptScore,
    thirdAttemptScore,
    attemptScore,
    maxAttemptScore,
    attemptPct,
  };
}

function applyCheckTelemetry(
  prev: StoredModuleTelemetry,
  evaluations: Array<{ key: string; answered: boolean; correct: boolean }>
): StoredModuleTelemetry {
  const nextStats: Record<string, ItemAttemptStat> = { ...prev.itemStats };
  for (const item of evaluations) {
    const existing = nextStats[item.key] ?? {
      attempts: 0,
      firstCorrectAttempt: null,
      lastCorrect: false,
    };

    if (!item.answered) {
      nextStats[item.key] = {
        attempts: existing.attempts,
        firstCorrectAttempt: null,
        lastCorrect: false,
      };
      continue;
    }

    // Already solved on previous check and still correct -> preserve original try count
    if (existing.lastCorrect && item.correct && existing.firstCorrectAttempt !== null) {
      nextStats[item.key] = { ...existing, lastCorrect: true };
      continue;
    }

    const nextAttempts = existing.attempts + 1;
    nextStats[item.key] = {
      attempts: nextAttempts,
      firstCorrectAttempt: item.correct ? nextAttempts : null,
      lastCorrect: item.correct,
    };
  }

  return {
    checkCount: prev.checkCount + 1,
    resetCount: prev.resetCount,
    itemStats: nextStats,
  };
}

function loadExistingTelemetry(studentId: string, moduleId: WarModuleId): StoredModuleTelemetry {
  const row = db
    .prepare(
      'SELECT telemetry_json FROM war1812_progress WHERE student_id = ? AND module_id = ?'
    )
    .get(studentId, moduleId) as { telemetry_json: string } | undefined;
  return parseStoredTelemetry(row?.telemetry_json);
}

function createEmptyBundle(): StudentProgressBundle {
  return {
    m1: {
      roles: {},
      sigs: {},
      checked: false,
      score: 0,
      total: 10,
      pct: 0,
      stars: 0,
      completed: false,
      updatedAt: null,
      insights: createEmptyInsights(10),
    },
    m2: {
      placements: {},
      checked: false,
      score: 0,
      total: 6,
      pct: 0,
      stars: 0,
      completed: false,
      updatedAt: null,
      insights: createEmptyInsights(6),
    },
    m3: {
      slots: [null, null, null, null, null, null, null],
      checked: false,
      score: 0,
      total: 7,
      pct: 0,
      stars: 0,
      completed: false,
      updatedAt: null,
      insights: createEmptyInsights(7),
    },
  };
}

function getStudentProgressBundle(studentId: string): StudentProgressBundle {
  const bundle = createEmptyBundle();
  const rows = db
    .prepare(
      `
      SELECT module_id, state_json, telemetry_json, checked, score, total, pct, stars, completed, updated_at
      FROM war1812_progress
      WHERE student_id = ?
    `
    )
    .all(studentId) as Array<{
    module_id: WarModuleId;
    state_json: string;
    telemetry_json: string;
    checked: number;
    score: number;
    total: number;
    pct: number;
    stars: number;
    completed: number;
    updated_at: string;
  }>;

  for (const row of rows) {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(row.state_json) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    const telemetry = parseStoredTelemetry(row.telemetry_json);
    const isChecked = row.checked === 1;

    if (row.module_id === 'm1') {
      bundle.m1 = {
        roles:
          typeof parsed.roles === 'object' && parsed.roles !== null
            ? (parsed.roles as Record<string, string>)
            : {},
        sigs:
          typeof parsed.sigs === 'object' && parsed.sigs !== null
            ? (parsed.sigs as Record<string, string>)
            : {},
        checked: isChecked,
        score: Number(row.score),
        total: 10,
        pct: Number(row.pct),
        stars: Number(row.stars),
        completed: row.completed === 1,
        updatedAt: row.updated_at,
        insights: computeInsightsFromTelemetry('m1', telemetry, isChecked),
      };
    } else if (row.module_id === 'm2') {
      bundle.m2 = {
        placements:
          typeof parsed.placements === 'object' && parsed.placements !== null
            ? (parsed.placements as Record<string, 'upper' | 'lower'>)
            : {},
        checked: isChecked,
        score: Number(row.score),
        total: 6,
        pct: Number(row.pct),
        stars: Number(row.stars),
        completed: row.completed === 1,
        updatedAt: row.updated_at,
        insights: computeInsightsFromTelemetry('m2', telemetry, isChecked),
      };
    } else if (row.module_id === 'm3') {
      const slotsArr = Array.isArray(parsed.slots)
        ? parsed.slots.slice(0, 7).map((v) => (typeof v === 'string' ? v : null))
        : [];
      while (slotsArr.length < 7) slotsArr.push(null);
      bundle.m3 = {
        slots: slotsArr,
        checked: isChecked,
        score: Number(row.score),
        total: 7,
        pct: Number(row.pct),
        stars: Number(row.stars),
        completed: row.completed === 1,
        updatedAt: row.updated_at,
        insights: computeInsightsFromTelemetry('m3', telemetry, isChecked),
      };
    }
  }

  return bundle;
}

function getUserById(userId: string): UserProfile | null {
  const row = db
    .prepare('SELECT id, email, full_name, role, created_at FROM users WHERE id = ?')
    .get(userId) as
    | {
        id: string;
        email: string;
        full_name: string;
        role: UserRole;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    createdAt: row.created_at,
  };
}

function getStudentEnrolledClasses(studentId: string): EnrolledClassInfo[] {
  const rows = db
    .prepare(
      `
      SELECT
        c.id AS class_id,
        c.class_name,
        c.subject,
        c.join_code,
        t.full_name AS teacher_name,
        t.email AS teacher_email,
        e.joined_at
      FROM enrollments e
      JOIN classes c ON c.id = e.class_id
      JOIN users t ON t.id = c.teacher_id
      WHERE e.student_id = ?
      ORDER BY e.joined_at DESC
    `
    )
    .all(studentId) as Array<{
    class_id: string;
    class_name: string;
    subject: string;
    join_code: string;
    teacher_name: string;
    teacher_email: string;
    joined_at: string;
  }>;

  return rows.map((r) => ({
    classId: r.class_id,
    className: r.class_name,
    subject: r.subject,
    joinCode: r.join_code,
    teacherName: r.teacher_name,
    teacherEmail: r.teacher_email,
    joinedAt: r.joined_at,
  }));
}

function getTeacherClasses(teacherId: string): TeacherClassInfo[] {
  const rows = db
    .prepare(
      `
      SELECT
        c.id,
        c.class_name,
        c.subject,
        c.join_code,
        c.created_at,
        COUNT(e.id) AS student_count
      FROM classes c
      LEFT JOIN enrollments e ON e.class_id = c.id
      WHERE c.teacher_id = ?
      GROUP BY c.id
      ORDER BY c.created_at ASC
    `
    )
    .all(teacherId) as Array<{
    id: string;
    class_name: string;
    subject: string;
    join_code: string;
    created_at: string;
    student_count: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    className: r.class_name,
    subject: r.subject,
    joinCode: r.join_code,
    studentCount: Number(r.student_count ?? 0),
    createdAt: r.created_at,
  }));
}

interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const claims = verifyToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  const user = getUserById(claims.sub);
  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }
  req.user = user;
  next();
}

function requireRole(role: UserRole) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({ error: `This action requires a ${role} account.` });
      return;
    }
    next();
  };
}

function sanitizeM1Input(raw: unknown): {
  roles: Record<string, string>;
  sigs: Record<string, string>;
} {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawRoles =
    typeof obj.roles === 'object' && obj.roles !== null
      ? (obj.roles as Record<string, unknown>)
      : {};
  const rawSigs =
    typeof obj.sigs === 'object' && obj.sigs !== null
      ? (obj.sigs as Record<string, unknown>)
      : {};

  const roles: Record<string, string> = {};
  const sigs: Record<string, string> = {};

  for (const [k, v] of Object.entries(rawRoles)) {
    if (PERSONALITY_IDS.has(k) && typeof v === 'string' && PERSONALITY_IDS.has(v)) {
      roles[k] = v;
    }
  }
  for (const [k, v] of Object.entries(rawSigs)) {
    if (PERSONALITY_IDS.has(k) && typeof v === 'string' && PERSONALITY_IDS.has(v)) {
      sigs[k] = v;
    }
  }
  return { roles, sigs };
}

function sanitizeM2Input(raw: unknown): {
  placements: Record<string, 'upper' | 'lower'>;
} {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawPlacements =
    typeof obj.placements === 'object' && obj.placements !== null
      ? (obj.placements as Record<string, unknown>)
      : {};

  const placements: Record<string, 'upper' | 'lower'> = {};
  for (const [k, v] of Object.entries(rawPlacements)) {
    if (BATTLE_THEATERS.has(k) && (v === 'upper' || v === 'lower')) {
      placements[k] = v;
    }
  }
  return { placements };
}

function sanitizeM3Input(raw: unknown): { slots: Array<string | null> } {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawSlots = Array.isArray(obj.slots) ? obj.slots.slice(0, 7) : [];
  const slots: Array<string | null> = [];
  for (let i = 0; i < 7; i += 1) {
    const val = rawSlots[i];
    if (typeof val === 'string' && TIMELINE_ORDER.has(val)) {
      slots.push(val);
    } else {
      slots.push(null);
    }
  }
  return { slots };
}

function upsertModuleRow(
  studentId: string,
  moduleId: WarModuleId,
  stateObj: Record<string, unknown>,
  telemetry: StoredModuleTelemetry,
  checked: boolean,
  score: number,
  total: number,
  pct: number,
  stars: number,
  completed: boolean
): void {
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO war1812_progress (id, student_id, module_id, state_json, telemetry_json, checked, score, total, pct, stars, completed, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, module_id) DO UPDATE SET
      state_json = excluded.state_json,
      telemetry_json = excluded.telemetry_json,
      checked = excluded.checked,
      score = excluded.score,
      total = excluded.total,
      pct = excluded.pct,
      stars = excluded.stars,
      completed = excluded.completed,
      updated_at = excluded.updated_at
  `
  ).run(
    crypto.randomUUID(),
    studentId,
    moduleId,
    JSON.stringify(stateObj),
    JSON.stringify(telemetry),
    checked ? 1 : 0,
    score,
    total,
    pct,
    stars,
    completed ? 1 : 0,
    now
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Auth: Register Student (@mytools2go.ca) or Teacher
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const role =
      body.role === 'teacher' ? 'teacher' : body.role === 'student' ? 'student' : null;
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const rawFullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const rawJoinCode =
      typeof body.joinCode === 'string' ? body.joinCode.trim().toUpperCase() : '';
    const rawClassName =
      typeof body.className === 'string' ? body.className.trim() : '';
    const rawSubject = typeof body.subject === 'string' ? body.subject.trim() : '';

    if (!role) {
      res.status(400).json({ error: 'Account role must be student or teacher.' });
      return;
    }

    if (role === 'student') {
      if (!STUDENT_EMAIL_REGEX.test(rawEmail)) {
        res.status(400).json({
          error:
            'Students must use their school login in first.last@mytools2go.ca format.',
        });
        return;
      }
    } else {
      if (!GENERAL_EMAIL_REGEX.test(rawEmail) || rawEmail.length > 140) {
        res.status(400).json({ error: 'Please enter a valid educator email address.' });
        return;
      }
      if (rawEmail.endsWith('@mytools2go.ca')) {
        res.status(400).json({
          error:
            'Emails ending in @mytools2go.ca are student accounts. Please use your teacher email for a Teacher account.',
        });
        return;
      }
    }

    if (password.length < 4 || password.length > 128) {
      res
        .status(400)
        .json({ error: 'Password must be between 4 and 128 characters.' });
      return;
    }

    const derivedName =
      rawFullName ||
      (role === 'student' ? deriveNameFromStudentEmail(rawEmail) : '');
    if (derivedName.length < 2 || derivedName.length > 80) {
      res
        .status(400)
        .json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }

    const existingUser = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(rawEmail) as { id: string } | undefined;
    if (existingUser) {
      res
        .status(409)
        .json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    let matchedClass: { id: string } | undefined;
    if (role === 'student' && rawJoinCode) {
      matchedClass = db
        .prepare('SELECT id FROM classes WHERE join_code = ?')
        .get(rawJoinCode) as { id: string } | undefined;
      if (!matchedClass) {
        res.status(400).json({
          error:
            'Class join code not found. Double-check the code with your teacher or leave it blank to join later.',
        });
        return;
      }
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(
      'INSERT INTO users (id, email, full_name, role, password_hash, is_sample, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
    ).run(userId, rawEmail, derivedName, role, passwordHash, now);

    if (role === 'student' && matchedClass) {
      db.prepare(
        'INSERT INTO enrollments (id, class_id, student_id, joined_at) VALUES (?, ?, ?, ?)'
      ).run(crypto.randomUUID(), matchedClass.id, userId, now);
    }

    if (role === 'teacher') {
      const defaultClassName =
        rawClassName.slice(0, 80) || 'Grade 7 History — Strand B';
      const defaultSubject = rawSubject.slice(0, 60) || 'War of 1812';
      const joinCode = generateUniqueJoinCode();
      db.prepare(
        'INSERT INTO classes (id, teacher_id, class_name, subject, join_code, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(crypto.randomUUID(), userId, defaultClassName, defaultSubject, joinCode, now);
    }

    const user = getUserById(userId)!;
    const token = signToken(user.id, user.role);

    res.status(201).json({
      token,
      user,
      enrolledClasses:
        user.role === 'student' ? getStudentEnrolledClasses(user.id) : [],
      teacherClasses:
        user.role === 'teacher' ? getTeacherClasses(user.id) : [],
    });
  });

  // Auth: Login
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const expectedRole =
      body.expectedRole === 'student' || body.expectedRole === 'teacher'
        ? body.expectedRole
        : null;

    if (!rawEmail || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare(
        'SELECT id, email, full_name, role, password_hash, created_at FROM users WHERE email = ?'
      )
      .get(rawEmail) as
      | {
          id: string;
          email: string;
          full_name: string;
          role: UserRole;
          password_hash: string;
          created_at: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (expectedRole && row.role !== expectedRole) {
      res.status(403).json({
        error:
          row.role === 'teacher'
            ? 'This email belongs to a Teacher account. Switch to the Teacher Dashboard tab to sign in.'
            : 'This email belongs to a Student account. Switch to the Student Login tab to sign in.',
      });
      return;
    }

    const user: UserProfile = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      createdAt: row.created_at,
    };

    const token = signToken(user.id, user.role);
    res.json({
      token,
      user,
      enrolledClasses:
        user.role === 'student' ? getStudentEnrolledClasses(user.id) : [],
      teacherClasses:
        user.role === 'teacher' ? getTeacherClasses(user.id) : [],
    });
  });

  // Auth: Me
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    res.json({
      user,
      enrolledClasses:
        user.role === 'student' ? getStudentEnrolledClasses(user.id) : [],
      teacherClasses:
        user.role === 'teacher' ? getTeacherClasses(user.id) : [],
    });
  });

  // Student: Join Teacher Class by Code
  app.post(
    '/api/classes/join',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const joinCode =
        typeof body.joinCode === 'string' ? body.joinCode.trim().toUpperCase() : '';

      if (!joinCode || joinCode.length > 20) {
        res.status(400).json({ error: 'Please enter a valid class join code.' });
        return;
      }

      const targetClass = db
        .prepare('SELECT id FROM classes WHERE join_code = ?')
        .get(joinCode) as { id: string } | undefined;

      if (!targetClass) {
        res.status(404).json({
          error: 'No class matched that code. Check the code with your teacher.',
        });
        return;
      }

      const now = new Date().toISOString();
      db.prepare(
        `
        INSERT INTO enrollments (id, class_id, student_id, joined_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(class_id, student_id) DO NOTHING
      `
      ).run(crypto.randomUUID(), targetClass.id, req.user!.id, now);

      res.json({
        enrolledClasses: getStudentEnrolledClasses(req.user!.id),
      });
    }
  );

  // Student: Leave Class
  app.delete(
    '/api/classes/leave/:classId',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const classId = req.params.classId;
      if (!classId || classId.length > 64) {
        res.status(400).json({ error: 'Invalid class ID.' });
        return;
      }
      db.prepare('DELETE FROM enrollments WHERE class_id = ? AND student_id = ?').run(
        classId,
        req.user!.id
      );
      res.json({
        enrolledClasses: getStudentEnrolledClasses(req.user!.id),
      });
    }
  );

  // Progress: Get current user's War of 1812 progress bundle
  app.get('/api/progress', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const progress = getStudentProgressBundle(req.user!.id);
    res.json({ progress });
  });

  // Progress: Save draft, check answers, or reset module (server-verified scoring)
  app.put(
    '/api/progress/:moduleId',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const moduleId = req.params.moduleId;
      if (moduleId !== 'm1' && moduleId !== 'm2' && moduleId !== 'm3') {
        res.status(400).json({ error: 'Invalid War of 1812 module ID.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const action =
        body.action === 'check'
          ? 'check'
          : body.action === 'reset'
            ? 'reset'
            : 'draft';

      const existingTelemetry = loadExistingTelemetry(req.user!.id, moduleId);

      if (action === 'reset') {
        const preservedStats: Record<string, ItemAttemptStat> = {};
        for (const [k, st] of Object.entries(existingTelemetry.itemStats)) {
          preservedStats[k] = {
            attempts: st.attempts,
            firstCorrectAttempt: null,
            lastCorrect: false,
          };
        }
        const nextTelemetry: StoredModuleTelemetry = {
          checkCount: existingTelemetry.checkCount,
          resetCount: existingTelemetry.resetCount + 1,
          itemStats: preservedStats,
        };
        const emptyState =
          moduleId === 'm1'
            ? { roles: {}, sigs: {} }
            : moduleId === 'm2'
              ? { placements: {} }
              : { slots: [null, null, null, null, null, null, null] };
        const total = moduleId === 'm1' ? 10 : moduleId === 'm2' ? 6 : 7;

        upsertModuleRow(
          req.user!.id,
          moduleId,
          emptyState,
          nextTelemetry,
          false,
          0,
          total,
          0,
          0,
          false
        );
        res.json({ progress: getStudentProgressBundle(req.user!.id) });
        return;
      }

      if (moduleId === 'm1') {
        const clean = sanitizeM1Input(body.state);
        if (action === 'check') {
          let score = 0;
          const evals: Array<{ key: string; answered: boolean; correct: boolean }> = [];
          for (const p of PERSONALITIES) {
            const roleCorrect = clean.roles[p.id] === p.id;
            const sigCorrect = clean.sigs[p.id] === p.id;
            if (roleCorrect) score += 1;
            if (sigCorrect) score += 1;
            evals.push({
              key: `role:${p.id}`,
              answered: Boolean(clean.roles[p.id]),
              correct: roleCorrect,
            });
            evals.push({
              key: `sig:${p.id}`,
              answered: Boolean(clean.sigs[p.id]),
              correct: sigCorrect,
            });
          }
          const nextTelemetry = applyCheckTelemetry(existingTelemetry, evals);
          const insights = computeInsightsFromTelemetry('m1', nextTelemetry, true);
          const pct = Math.round((score / 10) * 100);
          const stars = computeStarsFromAttemptPct(insights.attemptPct);
          upsertModuleRow(
            req.user!.id,
            'm1',
            clean,
            nextTelemetry,
            true,
            score,
            10,
            pct,
            stars,
            true
          );
        } else {
          upsertModuleRow(
            req.user!.id,
            'm1',
            clean,
            existingTelemetry,
            false,
            0,
            10,
            0,
            0,
            false
          );
        }
      } else if (moduleId === 'm2') {
        const clean = sanitizeM2Input(body.state);
        if (action === 'check') {
          let score = 0;
          const evals: Array<{ key: string; answered: boolean; correct: boolean }> = [];
          for (const b of BATTLES) {
            const correct = clean.placements[b.id] === b.theater;
            if (correct) score += 1;
            evals.push({
              key: `battle:${b.id}`,
              answered: Boolean(clean.placements[b.id]),
              correct,
            });
          }
          const nextTelemetry = applyCheckTelemetry(existingTelemetry, evals);
          const insights = computeInsightsFromTelemetry('m2', nextTelemetry, true);
          const pct = Math.round((score / 6) * 100);
          const stars = computeStarsFromAttemptPct(insights.attemptPct);
          upsertModuleRow(
            req.user!.id,
            'm2',
            clean,
            nextTelemetry,
            true,
            score,
            6,
            pct,
            stars,
            true
          );
        } else {
          upsertModuleRow(
            req.user!.id,
            'm2',
            clean,
            existingTelemetry,
            false,
            0,
            6,
            0,
            0,
            false
          );
        }
      } else if (moduleId === 'm3') {
        const clean = sanitizeM3Input(body.state);
        if (action === 'check') {
          let score = 0;
          const evals: Array<{ key: string; answered: boolean; correct: boolean }> = [];
          for (let i = 0; i < TIMELINE_EVENTS.length; i += 1) {
            const placedId = clean.slots[i];
            const correct = Boolean(placedId && TIMELINE_ORDER.get(placedId) === i);
            if (correct) score += 1;
            evals.push({
              key: `slot:${i}`,
              answered: Boolean(placedId),
              correct,
            });
          }
          const nextTelemetry = applyCheckTelemetry(existingTelemetry, evals);
          const insights = computeInsightsFromTelemetry('m3', nextTelemetry, true);
          const pct = Math.round((score / 7) * 100);
          const stars = computeStarsFromAttemptPct(insights.attemptPct);
          upsertModuleRow(
            req.user!.id,
            'm3',
            clean,
            nextTelemetry,
            true,
            score,
            7,
            pct,
            stars,
            true
          );
        } else {
          upsertModuleRow(
            req.user!.id,
            'm3',
            clean,
            existingTelemetry,
            false,
            0,
            7,
            0,
            0,
            false
          );
        }
      }

      res.json({ progress: getStudentProgressBundle(req.user!.id) });
    }
  );

  // Teacher: List classes
  app.get(
    '/api/teacher/classes',
    requireAuth,
    requireRole('teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      res.json({ classes: getTeacherClasses(req.user!.id) });
    }
  );

  // Teacher: Create new class
  app.post(
    '/api/teacher/classes',
    requireAuth,
    requireRole('teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const className = typeof body.className === 'string' ? body.className.trim() : '';
      const subject = typeof body.subject === 'string' ? body.subject.trim() : '';

      if (className.length < 2 || className.length > 80) {
        res
          .status(400)
          .json({ error: 'Class name must be between 2 and 80 characters.' });
        return;
      }
      if (subject.length < 2 || subject.length > 60) {
        res
          .status(400)
          .json({ error: 'Subject must be between 2 and 60 characters.' });
        return;
      }

      const id = crypto.randomUUID();
      const joinCode = generateUniqueJoinCode();
      const now = new Date().toISOString();

      db.prepare(
        'INSERT INTO classes (id, teacher_id, class_name, subject, join_code, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, req.user!.id, className, subject, joinCode, now);

      res.status(201).json({
        classes: getTeacherClasses(req.user!.id),
        createdClassId: id,
      });
    }
  );

  // Teacher: Regenerate Join Code
  app.post(
    '/api/teacher/classes/:classId/regenerate-code',
    requireAuth,
    requireRole('teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const classId = req.params.classId;
      const owned = db
        .prepare('SELECT id FROM classes WHERE id = ? AND teacher_id = ?')
        .get(classId, req.user!.id) as { id: string } | undefined;

      if (!owned) {
        res.status(404).json({ error: 'Class not found.' });
        return;
      }

      const newCode = generateUniqueJoinCode();
      db.prepare('UPDATE classes SET join_code = ? WHERE id = ?').run(newCode, classId);

      res.json({
        joinCode: newCode,
        classes: getTeacherClasses(req.user!.id),
      });
    }
  );

  // Teacher: Class Dashboard Roster & Progress
  app.get(
    '/api/teacher/classes/:classId/dashboard',
    requireAuth,
    requireRole('teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const classId = req.params.classId;
      const classRow = db
        .prepare(
          `
          SELECT id, class_name, subject, join_code, created_at
          FROM classes
          WHERE id = ? AND teacher_id = ?
        `
        )
        .get(classId, req.user!.id) as
        | {
            id: string;
            class_name: string;
            subject: string;
            join_code: string;
            created_at: string;
          }
        | undefined;

      if (!classRow) {
        res.status(404).json({ error: 'Class not found or access denied.' });
        return;
      }

      const enrolledStudents = db
        .prepare(
          `
          SELECT u.id, u.email, u.full_name, u.is_sample, e.joined_at
          FROM enrollments e
          JOIN users u ON u.id = e.student_id
          WHERE e.class_id = ?
          ORDER BY u.full_name ASC
        `
        )
        .all(classId) as Array<{
        id: string;
        email: string;
        full_name: string;
        is_sample: number;
        joined_at: string;
      }>;

      const students: StudentDashboardRow[] = enrolledStudents.map((stu) => {
        const progress = getStudentProgressBundle(stu.id);
        const completedCount =
          (progress.m1.completed ? 1 : 0) +
          (progress.m2.completed ? 1 : 0) +
          (progress.m3.completed ? 1 : 0);
        const stars = progress.m1.stars + progress.m2.stars + progress.m3.stars;
        const attemptScore =
          progress.m1.insights.attemptScore +
          progress.m2.insights.attemptScore +
          progress.m3.insights.attemptScore;
        const maxAttemptScore =
          progress.m1.insights.maxAttemptScore +
          progress.m2.insights.maxAttemptScore +
          progress.m3.insights.maxAttemptScore;
        const avgPct =
          maxAttemptScore > 0
            ? Math.round((attemptScore / maxAttemptScore) * 100)
            : 0;
        const completionPct = Math.round((completedCount / 3) * 100);
        const certUnlocked =
          progress.m1.completed &&
          progress.m2.completed &&
          progress.m3.completed &&
          progress.m1.pct >= 50 &&
          progress.m2.pct >= 50 &&
          progress.m3.pct >= 50;

        const dates = [
          progress.m1.updatedAt,
          progress.m2.updatedAt,
          progress.m3.updatedAt,
        ]
          .filter((d): d is string => Boolean(d))
          .sort();

        return {
          studentId: stu.id,
          email: stu.email,
          fullName: stu.full_name,
          isSample: stu.is_sample === 1,
          joinedAt: stu.joined_at,
          completionPct,
          completedCount,
          avgPct,
          attemptScore,
          maxAttemptScore,
          stars,
          certUnlocked,
          progress,
          lastActiveAt: dates.length > 0 ? dates[dates.length - 1] : null,
        };
      });

      res.json({
        classInfo: {
          id: classRow.id,
          className: classRow.class_name,
          subject: classRow.subject,
          joinCode: classRow.join_code,
          studentCount: students.length,
          createdAt: classRow.created_at,
          teacherName: req.user!.fullName,
          teacherEmail: req.user!.email,
        },
        students,
      });
    }
  );

  // Teacher: Remove student from class
  app.delete(
    '/api/teacher/classes/:classId/students/:studentId',
    requireAuth,
    requireRole('teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const { classId, studentId } = req.params;
      const owned = db
        .prepare('SELECT id FROM classes WHERE id = ? AND teacher_id = ?')
        .get(classId, req.user!.id) as { id: string } | undefined;

      if (!owned) {
        res.status(404).json({ error: 'Class not found.' });
        return;
      }

      db.prepare('DELETE FROM enrollments WHERE class_id = ? AND student_id = ?').run(
        classId,
        studentId
      );

      res.json({ removed: true });
    }
  );

  // Teacher: Reset enrolled student's password
  app.post(
    '/api/teacher/classes/:classId/students/:studentId/reset-password',
    requireAuth,
    requireRole('teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const { classId, studentId } = req.params;
      const body = req.body as Record<string, unknown>;
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (newPassword.length < 4 || newPassword.length > 128) {
        res
          .status(400)
          .json({ error: 'New password must be between 4 and 128 characters.' });
        return;
      }

      const enrolledStudent = db
        .prepare(
          `
          SELECT u.id, u.full_name, u.email
          FROM classes c
          JOIN enrollments e ON e.class_id = c.id
          JOIN users u ON u.id = e.student_id
          WHERE c.id = ? AND c.teacher_id = ? AND e.student_id = ? AND u.role = 'student'
        `
        )
        .get(classId, req.user!.id, studentId) as
        | { id: string; full_name: string; email: string }
        | undefined;

      if (!enrolledStudent) {
        res.status(404).json({
          error: 'Student not found in this class or access denied.',
        });
        return;
      }

      const nextHash = hashPassword(newPassword);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
        nextHash,
        enrolledStudent.id
      );

      res.json({
        updated: true,
        studentId: enrolledStudent.id,
        fullName: enrolledStudent.full_name,
        email: enrolledStudent.email,
      });
    }
  );

  // Teacher: Update enrolled student's display name
  app.patch(
    '/api/teacher/classes/:classId/students/:studentId',
    requireAuth,
    requireRole('teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const { classId, studentId } = req.params;
      const body = req.body as Record<string, unknown>;
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';

      if (fullName.length < 2 || fullName.length > 80) {
        res
          .status(400)
          .json({ error: 'Student name must be between 2 and 80 characters.' });
        return;
      }

      const enrolledStudent = db
        .prepare(
          `
          SELECT u.id
          FROM classes c
          JOIN enrollments e ON e.class_id = c.id
          JOIN users u ON u.id = e.student_id
          WHERE c.id = ? AND c.teacher_id = ? AND e.student_id = ? AND u.role = 'student'
        `
        )
        .get(classId, req.user!.id, studentId) as { id: string } | undefined;

      if (!enrolledStudent) {
        res.status(404).json({
          error: 'Student not found in this class or access denied.',
        });
        return;
      }

      db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(
        fullName,
        enrolledStudent.id
      );

      res.json({
        updated: true,
        studentId: enrolledStudent.id,
        fullName,
      });
    }
  );

  // Mount Vite middleware in development or static dist in production
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`War of 1812 Learning Portal listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
