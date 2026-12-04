import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCopy,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  UserCog,
  UserMinus,
} from 'lucide-react';
import { BATTLES, PERSONALITIES, TIMELINE_EVENTS } from '../data/war1812';
import {
  createTeacherClass,
  fetchClassDashboard,
  regenerateTeacherCode,
  removeStudentFromClass,
  resetStudentPassword,
  updateStudentName,
} from '../lib/api';
import {
  buildClassRosterRows,
  copyRowsForGoogleSheets,
  downloadStudentGoogleSheetsXlsx,
  downloadStudentPdf,
  downloadTeacherCsv,
  downloadTeacherGoogleSheetsXlsx,
  downloadTeacherPdf,
} from '../lib/reports';
import {
  AttemptInsightStrip,
  aggregateInsights,
  getAccuracySignal,
} from './war1812/AttemptInsightStrip';
import type {
  ClassDashboardData,
  StudentDashboardRow,
  TeacherClassInfo,
  WarModuleId,
} from '../types/academy';

interface TeacherDashboardViewProps {
  token: string;
  teacherClasses: TeacherClassInfo[];
  onTeacherClassesChange: (classes: TeacherClassInfo[]) => void;
  onSignOut: () => void;
}

export function TeacherDashboardView({
  token,
  teacherClasses,
  onTeacherClassesChange,
  onSignOut,
}: TeacherDashboardViewProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>(
    teacherClasses[0]?.id ?? ''
  );
  const [dashboard, setDashboard] = useState<ClassDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'complete' | 'inprogress' | 'notstarted'
  >('all');
  const [sortBy, setSortBy] = useState<
    'name' | 'avg-desc' | 'comp-desc' | 'stars-desc'
  >('name');
  const [selectedStudent, setSelectedStudent] =
    useState<StudentDashboardRow | null>(null);

  const [showNewClassForm, setShowNewClassForm] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newSubject, setNewSubject] = useState('Grade 7 History · War of 1812');
  const [creatingClass, setCreatingClass] = useState(false);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSheets, setCopiedSheets] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  // Module-specific drill-down state
  const [selectedModule, setSelectedModule] = useState<'all' | WarModuleId>('all');
  const [expandedModuleStudentId, setExpandedModuleStudentId] = useState<string | null>(
    null
  );

  // Student Management view state
  const [showStudentManagement, setShowStudentManagement] = useState(false);
  const [mgmtSearch, setMgmtSearch] = useState('');
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [editNameTargetId, setEditNameTargetId] = useState<string | null>(null);
  const [editNameInput, setEditNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [mgmtNotice, setMgmtNotice] = useState<{
    message: string;
    credentials?: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  useEffect(() => {
    if (!selectedClassId && teacherClasses.length > 0) {
      setSelectedClassId(teacherClasses[0].id);
    }
  }, [teacherClasses, selectedClassId]);

  const loadDashboard = async (classId: string) => {
    if (!classId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchClassDashboard(token, classId);
      setDashboard(data);
      if (selectedStudent) {
        const refreshed =
          data.students.find((s) => s.studentId === selectedStudent.studentId) ?? null;
        setSelectedStudent(refreshed);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load class dashboard.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedClassId) {
      loadDashboard(selectedClassId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClassId, token]);

  const handleCreateClass = async (e: FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim() || !newSubject.trim()) return;
    setCreatingClass(true);
    setError(null);
    try {
      const res = await createTeacherClass(token, {
        className: newClassName.trim(),
        subject: newSubject.trim(),
      });
      onTeacherClassesChange(res.classes);
      setSelectedClassId(res.createdClassId);
      setNewClassName('');
      setShowNewClassForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create class.');
    } finally {
      setCreatingClass(false);
    }
  };

  const handleRegenerateCode = async () => {
    if (!selectedClassId) return;
    setRegenerating(true);
    try {
      const res = await regenerateTeacherCode(token, selectedClassId);
      onTeacherClassesChange(res.classes);
      await loadDashboard(selectedClassId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not regenerate code.');
    } finally {
      setRegenerating(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyRosterForSheets = async () => {
    if (!dashboard) return;
    const rows = buildClassRosterRows(dashboard);
    await copyRowsForGoogleSheets(rows);
    setCopiedSheets(true);
    setTimeout(() => setCopiedSheets(false), 2500);
  };

  const handleRemoveStudent = async (studentId: string) => {
    if (!selectedClassId) return;
    try {
      await removeStudentFromClass(token, selectedClassId, studentId);
      if (selectedStudent?.studentId === studentId) {
        setSelectedStudent(null);
      }
      await loadDashboard(selectedClassId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove student.');
    }
  };

  const generateTempPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    setNewPasswordInput(`1812-${suffix}`);
  };

  const handleSaveStudentPassword = async (e: FormEvent, stu: StudentDashboardRow) => {
    e.preventDefault();
    if (!selectedClassId) return;
    const trimmed = newPasswordInput;
    if (trimmed.length < 4 || trimmed.length > 128) {
      setError('Temporary password must be between 4 and 128 characters.');
      return;
    }
    setSavingPassword(true);
    setError(null);
    try {
      await resetStudentPassword(token, selectedClassId, stu.studentId, trimmed);
      setResetTargetId(null);
      setNewPasswordInput('');
      setMgmtNotice({
        message: `Password updated for ${stu.fullName} (${stu.email}).`,
        credentials: `Email: ${stu.email} | Temporary Password: ${trimmed}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset student password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveStudentName = async (e: FormEvent, stu: StudentDashboardRow) => {
    e.preventDefault();
    if (!selectedClassId) return;
    const trimmed = editNameInput.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      setError('Student name must be between 2 and 80 characters.');
      return;
    }
    setSavingName(true);
    setError(null);
    try {
      await updateStudentName(token, selectedClassId, stu.studentId, trimmed);
      setEditNameTargetId(null);
      setEditNameInput('');
      setMgmtNotice({
        message: `Updated display name to ${trimmed} (${stu.email}).`,
      });
      await loadDashboard(selectedClassId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update student name.');
    } finally {
      setSavingName(false);
    }
  };

  const handleCopyCredentials = async (creds: string) => {
    await navigator.clipboard.writeText(creds);
    setCopiedCreds(true);
    setTimeout(() => setCopiedCreds(false), 2000);
  };

  const classStats = useMemo(() => {
    const list = dashboard?.students ?? [];
    const total = list.length;
    if (total === 0) {
      return {
        total: 0,
        classAvg: 0,
        fullCompPct: 0,
        totalStars: 0,
        m1Avg: 0,
        m2Avg: 0,
        m3Avg: 0,
      };
    }
    const classAvg = Math.round(
      list.reduce((s, st) => s + st.avgPct, 0) / total
    );
    const fullCount = list.filter((st) => st.completedCount === 3).length;
    const fullCompPct = Math.round((fullCount / total) * 100);
    const totalStars = list.reduce((s, st) => s + st.stars, 0);
    const m1Avg = Math.round(
      list.reduce((s, st) => s + st.progress.m1.insights.attemptPct, 0) / total
    );
    const m2Avg = Math.round(
      list.reduce((s, st) => s + st.progress.m2.insights.attemptPct, 0) / total
    );
    const m3Avg = Math.round(
      list.reduce((s, st) => s + st.progress.m3.insights.attemptPct, 0) / total
    );

    return { total, classAvg, fullCompPct, totalStars, m1Avg, m2Avg, m3Avg };
  }, [dashboard]);

  const filteredStudents = useMemo(() => {
    const list = dashboard?.students ?? [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = list.filter((stu) => {
      const matchesSearch =
        !q ||
        stu.fullName.toLowerCase().includes(q) ||
        stu.email.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (filterMode === 'complete') return stu.completedCount === 3;
      if (filterMode === 'inprogress')
        return stu.completedCount > 0 && stu.completedCount < 3;
      if (filterMode === 'notstarted') return stu.completedCount === 0;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'avg-desc') return b.avgPct - a.avgPct;
      if (sortBy === 'comp-desc') return b.completionPct - a.completionPct;
      if (sortBy === 'stars-desc') return b.stars - a.stars;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [dashboard, searchQuery, filterMode, sortBy]);

  return (
    <div className="space-y-6">
      {/* Top Briefing Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#17181a] pb-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="bg-[#f2b705] text-[#17181a] font-bold text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-xs">
            TEACHER ANALYTICS
          </span>
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            GRADE 7 HISTORY · WAR OF 1812 CLASSROOM ROSTER
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowStudentManagement((prev) => !prev);
              setMgmtNotice(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
              showStudentManagement
                ? 'bg-[#1f4e5f] text-[#faf9f5]'
                : 'bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f]'
            }`}
          >
            {showStudentManagement ? (
              <ArrowLeft className="w-3.5 h-3.5" />
            ) : (
              <UserCog className="w-3.5 h-3.5" />
            )}
            {showStudentManagement ? 'Back to Analytics' : 'Student Management'}
          </button>
          <button
            type="button"
            onClick={() => loadDashboard(selectedClassId)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#f1efe8] whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#f1efe8] whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      <div>
        <h1 className="font-headline text-3xl sm:text-4xl font-semibold text-[#17181a] tracking-tight">
          Class Progress &amp; Mastery Overview
        </h1>
        <p className="text-base font-semibold text-[#1f4e5f] mt-1">
          Real-time completion percentages, module scores, and certification tracking across connected @mytools2go.ca student accounts.
        </p>
      </div>

      {/* Class Selector + Prominent Join Code Box */}
      <div className="bg-white border border-[#dedad0] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#dedad0]">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="teacher-class-select"
              className="font-mono text-xs text-[#56585c] uppercase tracking-wider"
            >
              ACTIVE CLASS:
            </label>
            <select
              id="teacher-class-select"
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSelectedStudent(null);
              }}
              className="px-3 py-2 text-sm font-semibold text-[#17181a] bg-[#faf9f5] border border-[#dedad0] rounded focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]"
            >
              {teacherClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.className} ({cls.joinCode})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowNewClassForm((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f] transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create New Class
          </button>
        </div>

        {showNewClassForm && (
          <form
            onSubmit={handleCreateClass}
            className="p-4 bg-[#f1efe8] border border-[#dedad0] rounded grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label className="block font-mono text-xs text-[#56585c] uppercase mb-1">
                Class Name
              </label>
              <input
                type="text"
                required
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="e.g. Grade 7 History — Period 2"
                className="w-full px-3 py-2 text-sm border border-[#dedad0] rounded bg-white"
              />
            </div>
            <div>
              <label className="block font-mono text-xs text-[#56585c] uppercase mb-1">
                Subject / Strand
              </label>
              <input
                type="text"
                required
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#dedad0] rounded bg-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={creatingClass}
                className="flex-1 px-4 py-2 text-xs font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f]"
              >
                {creatingClass ? 'Creating...' : 'Create Class'}
              </button>
              <button
                type="button"
                onClick={() => setShowNewClassForm(false)}
                className="px-3 py-2 text-xs font-semibold rounded bg-white border border-[#dedad0]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {dashboard && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#f1efe8] border-t-[1.5px] border-[#17181a] rounded p-4">
            <div>
              <div className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                STUDENT CLASS JOIN CODE · SHARE WITH STUDENTS USING @mytools2go.ca
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-1.5">
                <span className="font-mono text-2xl font-bold tracking-wider text-[#17181a] select-all">
                  {dashboard.classInfo.joinCode}
                </span>
                <span className="text-sm text-[#56585c]">
                  {dashboard.classInfo.className} · {dashboard.classInfo.subject}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyCode(dashboard.classInfo.joinCode)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#f2b705] text-[#17181a] hover:bg-[#f5e6c4] transition-colors whitespace-nowrap"
              >
                {copiedCode ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#2b6e52]" />
                ) : (
                  <ClipboardCopy className="w-3.5 h-3.5" />
                )}
                {copiedCode ? 'Copied Code!' : 'Copy Join Code'}
              </button>
              <button
                type="button"
                disabled={regenerating}
                onClick={handleRegenerateCode}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#faf9f5] transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate Code
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 bg-[#fdeceb] border border-[#b42318] rounded text-sm text-[#b42318]"
        >
          {error}
        </div>
      )}

      {showStudentManagement && dashboard ? (
        /* ================= STUDENT MANAGEMENT PANEL ================= */
        <section
          aria-label="Student Management"
          className="bg-white border border-[#dedad0] rounded-md p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dedad0] pb-4">
            <div>
              <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                CLASS ROSTER &amp; CREDENTIALS
              </span>
              <h2 className="font-headline text-2xl font-semibold text-[#17181a] mt-0.5">
                Student Management · {dashboard.classInfo.className}
              </h2>
              <p className="text-sm text-[#56585c] mt-0.5">
                {dashboard.students.length} registered{' '}
                {dashboard.students.length === 1 ? 'student' : 'students'} · Join Code:{' '}
                <span className="font-mono font-semibold text-[#17181a]">
                  {dashboard.classInfo.joinCode}
                </span>
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#56585c] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={mgmtSearch}
                onChange={(e) => setMgmtSearch(e.target.value)}
                placeholder="Search registered students…"
                aria-label="Search registered students"
                className="w-full min-h-[40px] pl-9 pr-3 py-2 text-sm border border-[#dedad0] rounded bg-[#faf9f5]"
              />
            </div>
          </div>

          {mgmtNotice && (
            <div className="px-4 py-3 bg-[#e6f2ec] border border-[#2b6e52] rounded flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-[#2b6e52]">
                <strong className="block">{mgmtNotice.message}</strong>
                {mgmtNotice.credentials && (
                  <span className="font-mono text-xs block mt-0.5">
                    {mgmtNotice.credentials}
                  </span>
                )}
              </div>
              {mgmtNotice.credentials && (
                <button
                  type="button"
                  onClick={() => handleCopyCredentials(mgmtNotice.credentials!)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-white border border-[#2b6e52] text-[#2b6e52] hover:bg-[#faf9f5] whitespace-nowrap"
                >
                  {copiedCreds ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5" />
                  )}
                  {copiedCreds ? 'Copied!' : 'Copy Credentials'}
                </button>
              )}
            </div>
          )}

          {dashboard.students.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-[#dedad0] rounded bg-[#faf9f5]">
              <p className="text-sm text-[#56585c]">
                No students are registered in this class yet. Have students sign up with their{' '}
                <span className="font-mono">@mytools2go.ca</span> email and enter join code{' '}
                <strong className="font-mono text-[#17181a]">
                  {dashboard.classInfo.joinCode}
                </strong>
                .
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#dedad0] rounded">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#e6e2d6] border-b-[1.5px] border-[#17181a] font-mono text-xs uppercase tracking-wider">
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">School Login</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#dedad0]">
                  {dashboard.students
                    .filter((s) => {
                      const q = mgmtSearch.trim().toLowerCase();
                      return (
                        !q ||
                        s.fullName.toLowerCase().includes(q) ||
                        s.email.toLowerCase().includes(q)
                      );
                    })
                    .map((stu) => {
                      const isResetting = resetTargetId === stu.studentId;
                      const isEditingName = editNameTargetId === stu.studentId;
                      return (
                        <tr key={stu.studentId} className="align-top hover:bg-[#faf9f5]">
                          <td className="py-3 px-4">
                            {isEditingName ? (
                              <form
                                onSubmit={(e) => handleSaveStudentName(e, stu)}
                                className="flex flex-wrap items-center gap-2"
                              >
                                <input
                                  type="text"
                                  required
                                  value={editNameInput}
                                  onChange={(e) => setEditNameInput(e.target.value)}
                                  aria-label="Edit student name"
                                  className="px-2.5 py-1.5 text-sm border border-[#1f4e5f] rounded bg-white min-w-[180px]"
                                />
                                <button
                                  type="submit"
                                  disabled={savingName}
                                  className="px-3 py-1.5 text-xs font-semibold rounded bg-[#17181a] text-white hover:bg-[#1f4e5f] whitespace-nowrap"
                                >
                                  {savingName ? 'Saving...' : 'Save Name'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditNameTargetId(null)}
                                  className="px-2.5 py-1.5 text-xs font-semibold rounded bg-white border border-[#dedad0]"
                                >
                                  Cancel
                                </button>
                              </form>
                            ) : (
                              <div className="flex items-center gap-2">
                                <strong className="text-[#17181a]">{stu.fullName}</strong>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditNameTargetId(stu.studentId);
                                    setEditNameInput(stu.fullName);
                                    setResetTargetId(null);
                                  }}
                                  title="Edit student name"
                                  aria-label={`Edit name for ${stu.fullName}`}
                                  className="p-1 text-[#56585c] hover:text-[#17181a] rounded hover:bg-[#f1efe8]"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#56585c]">
                            {stu.email}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#56585c] tabular-nums">
                            {new Date(stu.joinedAt).toLocaleDateString('en-CA', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-col items-end gap-2">
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isResetting) {
                                      setResetTargetId(null);
                                      setNewPasswordInput('');
                                    } else {
                                      setResetTargetId(stu.studentId);
                                      setNewPasswordInput('');
                                      setEditNameTargetId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#f1efe8] text-[#17181a] border border-[#dedad0] hover:bg-[#e6e2d6] whitespace-nowrap"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  {isResetting ? 'Close Reset' : 'Reset Password'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStudent(stu.studentId)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded text-[#b42318] hover:bg-[#fdeceb] whitespace-nowrap"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              </div>

                              {isResetting && (
                                <form
                                  onSubmit={(e) => handleSaveStudentPassword(e, stu)}
                                  className="w-full max-w-md bg-[#f1efe8] border border-[#dedad0] rounded p-3 flex flex-wrap items-center gap-2 justify-end"
                                >
                                  <input
                                    type="text"
                                    required
                                    minLength={4}
                                    value={newPasswordInput}
                                    onChange={(e) => setNewPasswordInput(e.target.value)}
                                    placeholder="New temporary password (4+ chars)"
                                    aria-label={`New password for ${stu.fullName}`}
                                    className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs font-mono border border-[#dedad0] rounded bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={generateTempPassword}
                                    className="px-2.5 py-1.5 text-xs font-semibold rounded bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#faf9f5] whitespace-nowrap"
                                  >
                                    Generate
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={savingPassword}
                                    className="px-3 py-1.5 text-xs font-semibold rounded bg-[#17181a] text-white hover:bg-[#1f4e5f] disabled:opacity-50 whitespace-nowrap"
                                  >
                                    {savingPassword ? 'Saving...' : 'Save Password'}
                                  </button>
                                </form>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#dedad0] rounded-md p-4">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            CONNECTED STUDENTS
          </span>
          <div className="font-headline text-2xl font-semibold text-[#17181a] tabular-nums mt-1">
            {classStats.total}
          </div>
          <span className="font-mono text-[11px] text-[#1f4e5f] uppercase tracking-wider">
            ACTIVE ROSTER
          </span>
        </div>

        <div className="bg-white border border-[#dedad0] rounded-md p-4">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            CLASS ATTEMPT SCORE AVG
          </span>
          <div className="font-headline text-2xl font-semibold text-[#17181a] tabular-nums mt-1">
            {classStats.classAvg}%
          </div>
          <span className="font-mono text-[11px] text-[#1f4e5f] uppercase tracking-wider">
            3 / 2 / 1 / 0 PT RUBRIC
          </span>
        </div>

        <div className="bg-white border border-[#dedad0] rounded-md p-4">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            FULL COMPLETION RATE
          </span>
          <div className="font-headline text-2xl font-semibold text-[#17181a] tabular-nums mt-1">
            {classStats.fullCompPct}%
          </div>
          <span className="font-mono text-[11px] text-[#1f4e5f] uppercase tracking-wider">
            3 / 3 MODULES FINISHED
          </span>
        </div>

        <div className="bg-white border border-[#dedad0] rounded-md p-4">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            CLASS STARS EARNED
          </span>
          <div className="font-headline text-2xl font-semibold text-[#17181a] tabular-nums mt-1">
            {classStats.totalStars}
          </div>
          <span className="font-mono text-[11px] text-[#785008] uppercase tracking-wider">
            BASED ON ATTEMPT SCORE
          </span>
        </div>
      </div>

      {/* Clickable Module Selector Tabs */}
      <div className="bg-white border border-[#dedad0] rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider mr-1">
            MODULE VIEW:
          </span>
          {(
            [
              { id: 'all' as const, label: 'All Modules Overview (69 pts)' },
              { id: 'm1' as const, label: '01 · Main Personalities (30 pts)' },
              { id: 'm2' as const, label: '02 · Maps & Theaters (18 pts)' },
              { id: 'm3' as const, label: '03 · Timeline Sequencing (21 pts)' },
            ] as const
          ).map((tab) => {
            const active = selectedModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSelectedModule(tab.id);
                  setExpandedModuleStudentId(null);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#17181a] text-[#faf9f5]'
                    : 'bg-[#f1efe8] text-[#17181a] hover:bg-[#e6e2d6]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[11px] text-[#56585c]">
          1st = 3 pts · 2nd = 2 pts · 3rd = 1 pt · &gt;3 = 0 pts
        </span>
      </div>

      {/* Class Mastery Chart + Instructor Export Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#dedad0] rounded-md p-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                CLASS MASTERY BY MODULE
              </span>
              <h2 className="font-headline text-lg font-semibold text-[#17181a]">
                Average Score Comparison
              </h2>
            </div>
            <span className="font-mono text-xs px-2 py-0.5 rounded-xs bg-[#e6eff2] text-[#1f4e5f]">
              CLICK A BAR TO DRILL IN
            </span>
          </div>

          <svg
            viewBox="0 0 540 220"
            className="w-full h-[220px]"
            role="img"
            aria-label="Class average attempt score bar chart across modules"
          >
            <line x1="45" y1="175" x2="515" y2="175" stroke="#17181a" strokeWidth="1.5" />
            <line
              x1="45"
              y1="105"
              x2="515"
              y2="105"
              stroke="#dedad0"
              strokeDasharray="4 4"
            />
            <line
              x1="45"
              y1="35"
              x2="515"
              y2="35"
              stroke="#dedad0"
              strokeDasharray="4 4"
            />
            <text
              x="36"
              y="179"
              textAnchor="end"
              fill="#56585c"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              0%
            </text>
            <text
              x="36"
              y="109"
              textAnchor="end"
              fill="#56585c"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              50%
            </text>
            <text
              x="36"
              y="39"
              textAnchor="end"
              fill="#56585c"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              100%
            </text>
            {[
              { id: 'm1' as const, label: '01 Personalities', val: classStats.m1Avg, color: '#1f4e5f', x: 75 },
              {
                id: 'm2' as const,
                label: '02 Maps & Theaters',
                val: classStats.m2Avg,
                color: '#d99000',
                x: 235,
              },
              { id: 'm3' as const, label: '03 Timeline', val: classStats.m3Avg, color: '#2b6e52', x: 395 },
            ].map((b) => {
              const h = Math.round((b.val / 100) * 140);
              const y = 175 - h;
              const isSelectedBar = selectedModule === b.id;
              return (
                <g
                  key={b.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedModule(isSelectedBar ? 'all' : b.id);
                    setExpandedModuleStudentId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedModule(isSelectedBar ? 'all' : b.id);
                      setExpandedModuleStudentId(null);
                    }
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={b.x - 6}
                    y={28}
                    width="96"
                    height="176"
                    rx="4"
                    fill={isSelectedBar ? '#f1efe8' : 'transparent'}
                    stroke={isSelectedBar ? '#17181a' : 'transparent'}
                    strokeWidth="1"
                  />
                  <rect x={b.x} y={y} width="84" height={h} rx="3" fill={b.color} />
                  <text
                    x={b.x + 42}
                    y={y - 8}
                    textAnchor="middle"
                    fill="#17181a"
                    fontSize="13"
                    fontWeight="600"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {b.val}%
                  </text>
                  <text
                    x={b.x + 42}
                    y={197}
                    textAnchor="middle"
                    fill="#17181a"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {b.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Instructor Downloads */}
        <div className="lg:col-span-5 bg-[#f1efe8] border-t-[1.5px] border-[#17181a] rounded p-5 flex flex-col justify-between">
          <div>
            <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
              INSTRUCTOR REPORTS
            </span>
            <h2 className="font-headline text-lg font-semibold text-[#17181a] mt-0.5">
              Download Class Progress
            </h2>
            <p className="text-sm text-[#56585c] mt-1.5 leading-relaxed">
              Export all connected students&apos; War of 1812 scores, stars, and completion metrics to Google Sheets or PDF.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
            <button
              type="button"
              disabled={!dashboard || dashboard.students.length === 0}
              onClick={() => dashboard && downloadTeacherGoogleSheetsXlsx(dashboard)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded bg-[#2b6e52] text-white hover:opacity-95 disabled:opacity-45 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              Google Sheets (.xlsx)
            </button>
            <button
              type="button"
              disabled={!dashboard || dashboard.students.length === 0}
              onClick={() => dashboard && downloadTeacherPdf(dashboard)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f] disabled:opacity-45 whitespace-nowrap"
            >
              <FileText className="w-4 h-4 shrink-0" />
              Class PDF (.pdf)
            </button>
            <button
              type="button"
              disabled={!dashboard || dashboard.students.length === 0}
              onClick={() => dashboard && downloadTeacherCsv(dashboard)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#faf9f5] disabled:opacity-45 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              CSV (.csv)
            </button>
            <button
              type="button"
              disabled={!dashboard || dashboard.students.length === 0}
              onClick={handleCopyRosterForSheets}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#faf9f5] disabled:opacity-45 whitespace-nowrap"
            >
              <ClipboardCopy className="w-4 h-4 shrink-0" />
              {copiedSheets ? 'Copied Table!' : 'Copy for Sheets'}
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-[#f1efe8] border-t-[1.5px] border-[#17181a] rounded p-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label
            htmlFor="teacher-search"
            className="block font-mono text-xs text-[#56585c] uppercase mb-1"
          >
            Search Student Name or Email
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-[#56585c] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="teacher-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter roster…"
              className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm border border-[#dedad0] rounded bg-white"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="teacher-filter"
            className="block font-mono text-xs text-[#56585c] uppercase mb-1"
          >
            Completion Filter
          </label>
          <select
            id="teacher-filter"
            value={filterMode}
            onChange={(e) =>
              setFilterMode(
                e.target.value as 'all' | 'complete' | 'inprogress' | 'notstarted'
              )
            }
            className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#dedad0] rounded bg-white"
          >
            <option value="all">All Students</option>
            <option value="complete">Completed All 3 (100%)</option>
            <option value="inprogress">In Progress</option>
            <option value="notstarted">Not Started (0%)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="teacher-sort"
            className="block font-mono text-xs text-[#56585c] uppercase mb-1"
          >
            Sort By
          </label>
          <select
            id="teacher-sort"
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as 'name' | 'avg-desc' | 'comp-desc' | 'stars-desc'
              )
            }
            className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#dedad0] rounded bg-white"
          >
            <option value="name">Name (A–Z)</option>
            <option value="avg-desc">Overall Score (High–Low)</option>
            <option value="comp-desc">Completion % (High–Low)</option>
            <option value="stars-desc">Stars (High–Low)</option>
          </select>
        </div>
      </div>

      {/* Module-Specific Student Data View OR All Modules Roster */}
      {selectedModule !== 'all' ? (
        (() => {
          const modMeta =
            selectedModule === 'm1'
              ? {
                  id: 'm1' as const,
                  title: '01 · Main Personalities & Alliances',
                  subtitle: '10 items (5 figures × Role + Historical Significance) · Max 30 Attempt Points',
                  maxPts: 30,
                  totalItems: 10,
                }
              : selectedModule === 'm2'
                ? {
                    id: 'm2' as const,
                    title: '02 · Maps & Battle Theaters (1812–1814)',
                    subtitle: '6 battle sites sorted into Upper Canada or Lower Canada · Max 18 Attempt Points',
                    maxPts: 18,
                    totalItems: 6,
                  }
                : {
                    id: 'm3' as const,
                    title: '03 · Timeline Sequencing (1812–1815)',
                    subtitle: '7 chronological milestones ordered from 1812 to Treaty of Ghent · Max 21 Attempt Points',
                    maxPts: 21,
                    totalItems: 7,
                  };

          const modStudents = filteredStudents.map((stu) => ({
            stu,
            mod: stu.progress[modMeta.id],
          }));
          const modTotalCount = modStudents.length;
          const modCompletedCount = modStudents.filter((x) => x.mod.completed).length;
          const modAvgScore =
            modTotalCount > 0
              ? Math.round(
                  modStudents.reduce((sum, x) => sum + x.mod.insights.attemptScore, 0) /
                    modTotalCount
                )
              : 0;
          const modAvgPct =
            modMeta.maxPts > 0 ? Math.round((modAvgScore / modMeta.maxPts) * 100) : 0;
          const sum1st = modStudents.reduce(
            (sum, x) => sum + x.mod.insights.firstAttemptScore,
            0
          );
          const sum2nd = modStudents.reduce(
            (sum, x) => sum + x.mod.insights.secondAttemptScore,
            0
          );
          const sum3rd = modStudents.reduce(
            (sum, x) => sum + x.mod.insights.thirdAttemptScore,
            0
          );
          const sumOver3 = modStudents.reduce(
            (sum, x) => sum + x.mod.insights.overThreeTryCorrect,
            0
          );

          return (
            <section
              aria-label={`${modMeta.title} student breakdown`}
              className="bg-white border border-[#dedad0] rounded-md p-5 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dedad0] pb-4">
                <div>
                  <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                    MODULE-SPECIFIC STUDENT DATA
                  </span>
                  <h2 className="font-headline text-2xl font-semibold text-[#17181a] mt-0.5">
                    {modMeta.title}
                  </h2>
                  <p className="text-sm text-[#56585c] mt-0.5">{modMeta.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModule('all');
                    setExpandedModuleStudentId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#f1efe8] text-[#17181a] border border-[#dedad0] hover:bg-[#e6e2d6] whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All Modules Overview
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#faf9f5] border border-[#dedad0] rounded p-3.5">
                  <span className="font-mono text-[11px] text-[#56585c] uppercase">
                    STUDENTS COMPLETED
                  </span>
                  <div className="font-headline text-xl font-semibold text-[#17181a] tabular-nums mt-1">
                    {modCompletedCount} / {modTotalCount}
                  </div>
                </div>
                <div className="bg-[#faf9f5] border border-[#dedad0] rounded p-3.5">
                  <span className="font-mono text-[11px] text-[#56585c] uppercase">
                    AVG ATTEMPT SCORE
                  </span>
                  <div className="font-headline text-xl font-semibold text-[#17181a] tabular-nums mt-1">
                    {modAvgScore} / {modMeta.maxPts} pts ({modAvgPct}%)
                  </div>
                </div>
                <div className="bg-[#e6f2ec] border border-[#dedad0] rounded p-3.5">
                  <span className="font-mono text-[11px] text-[#2b6e52] uppercase">
                    CLASS 1ST ATTEMPT PTS (×3)
                  </span>
                  <div className="font-headline text-xl font-semibold text-[#2b6e52] tabular-nums mt-1">
                    {sum1st} pts
                  </div>
                </div>
                <div className="bg-[#faf9f5] border border-[#dedad0] rounded p-3.5">
                  <span className="font-mono text-[11px] text-[#56585c] uppercase">
                    2ND / 3RD / &gt;3 ATTEMPTS
                  </span>
                  <div className="font-mono text-sm font-semibold text-[#17181a] tabular-nums mt-1.5">
                    {sum2nd} pts · {sum3rd} pts · 0 pts ({sumOver3} &gt;3)
                  </div>
                </div>
              </div>

              {modStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#56585c] border border-dashed border-[#dedad0] rounded">
                  No students matched your current filter.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#dedad0] rounded">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#e6e2d6] border-b-[1.5px] border-[#17181a] font-mono text-xs uppercase tracking-wider">
                        <th className="py-3 px-4">Student</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Items Correct</th>
                        <th className="py-3 px-4 text-right">1st Att (×3)</th>
                        <th className="py-3 px-4 text-right">2nd Att (×2)</th>
                        <th className="py-3 px-4 text-right">3rd Att (×1)</th>
                        <th className="py-3 px-4 text-right">&gt;3 Att (×0)</th>
                        <th className="py-3 px-4 text-right">Attempt Score</th>
                        <th className="py-3 px-4">Checks &amp; Signal</th>
                        <th className="py-3 px-4 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dedad0]">
                      {modStudents.map(({ stu, mod }) => {
                        const sig = getAccuracySignal(mod.insights);
                        const isExpanded = expandedModuleStudentId === stu.studentId;
                        return (
                          <Fragment key={stu.studentId}>
                            <tr
                              className={isExpanded ? 'bg-[#f5e6c4]/40' : 'hover:bg-[#faf9f5]'}
                            >
                              <td className="py-3 px-4">
                                <strong className="text-[#17181a] block">{stu.fullName}</strong>
                                <span className="font-mono text-xs text-[#56585c]">
                                  {stu.email}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`font-mono text-xs font-medium px-2 py-0.5 rounded-xs ${
                                    mod.completed
                                      ? 'bg-[#e6f2ec] text-[#2b6e52]'
                                      : 'bg-[#f1efe8] text-[#56585c]'
                                  }`}
                                >
                                  {mod.completed ? 'Completed' : 'Pending'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {mod.checked ? `${mod.score}/${modMeta.totalItems}` : '—'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-[#2b6e52] font-semibold">
                                {mod.insights.firstAttemptScore} pts ({mod.insights.firstTryCorrect})
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-[#785008] font-semibold">
                                {mod.insights.secondAttemptScore} pts ({mod.insights.secondTryCorrect})
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1f4e5f] font-semibold">
                                {mod.insights.thirdAttemptScore} pts ({mod.insights.thirdTryCorrect})
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-[#b42318]">
                                0 pts ({mod.insights.overThreeTryCorrect})
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                                {mod.insights.attemptScore}/{mod.insights.maxAttemptScore} (
                                {mod.insights.attemptPct}%)
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-mono text-xs text-[#56585c] tabular-nums">
                                  {mod.insights.checkCount} checks
                                  {mod.insights.resetCount > 0
                                    ? ` · ${mod.insights.resetCount} resets`
                                    : ''}
                                </div>
                                <span
                                  className={`inline-block mt-1 font-mono text-[10px] font-medium px-1.5 py-0.5 rounded-xs ${sig.toneClass}`}
                                >
                                  {sig.label}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedModuleStudentId(
                                      isExpanded ? null : stu.studentId
                                    )
                                  }
                                  className="px-2.5 py-1 text-xs font-semibold rounded bg-[#f1efe8] text-[#17181a] hover:bg-[#e6e2d6] whitespace-nowrap"
                                >
                                  {isExpanded ? 'Hide Work' : 'View Work'}
                                </button>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${stu.studentId}-detail`} className="bg-[#faf9f5]">
                                <td colSpan={10} className="p-4 border-t border-[#dedad0]">
                                  {selectedModule === 'm1' && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                                      {PERSONALITIES.map((p) => {
                                        const rId = stu.progress.m1.roles[p.id];
                                        const sId = stu.progress.m1.sigs[p.id];
                                        const rOk = rId === p.id;
                                        const sOk = sId === p.id;
                                        return (
                                          <div
                                            key={p.id}
                                            className="bg-white border border-[#dedad0] rounded p-2.5 text-xs space-y-1"
                                          >
                                            <strong className="block text-[#17181a]">
                                              {p.name}
                                            </strong>
                                            <div className={rOk ? 'text-[#2b6e52]' : 'text-[#b42318]'}>
                                              Role: {rId ? (rOk ? 'Correct ✓' : `Placed ${rId} ×`) : 'Blank'}
                                            </div>
                                            <div className={sOk ? 'text-[#2b6e52]' : 'text-[#b42318]'}>
                                              Sig: {sId ? (sOk ? 'Correct ✓' : `Placed ${sId} ×`) : 'Blank'}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                  {selectedModule === 'm2' && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                      {BATTLES.map((b) => {
                                        const placed = stu.progress.m2.placements[b.id];
                                        const ok = placed === b.theater;
                                        return (
                                          <div
                                            key={b.id}
                                            className="bg-white border border-[#dedad0] rounded p-2.5 text-xs flex items-center justify-between gap-2"
                                          >
                                            <strong className="text-[#17181a]">{b.name}</strong>
                                            <span
                                              className={`font-mono ${
                                                !placed
                                                  ? 'text-[#56585c]'
                                                  : ok
                                                    ? 'text-[#2b6e52]'
                                                    : 'text-[#b42318]'
                                              }`}
                                            >
                                              {placed
                                                ? `${placed === 'upper' ? 'Upper' : 'Lower'} ${
                                                    ok ? '✓' : '×'
                                                  }`
                                                : 'Unplaced'}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                  {selectedModule === 'm3' && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                      {TIMELINE_EVENTS.map((ev, idx) => {
                                        const placedId = stu.progress.m3.slots[idx];
                                        const placedEv = placedId
                                          ? TIMELINE_EVENTS.find((x) => x.id === placedId)
                                          : null;
                                        const ok = placedId === ev.id;
                                        return (
                                          <div
                                            key={ev.id}
                                            className="bg-white border border-[#dedad0] rounded p-2.5 text-xs space-y-1"
                                          >
                                            <span className="font-mono text-[10px] text-[#56585c]">
                                              STEP {idx + 1} ({ev.dateLabel})
                                            </span>
                                            <div
                                              className={
                                                !placedEv
                                                  ? 'text-[#56585c]'
                                                  : ok
                                                    ? 'text-[#2b6e52] font-semibold'
                                                    : 'text-[#b42318]'
                                              }
                                            >
                                              {placedEv
                                                ? `${placedEv.title} ${ok ? '✓' : '×'}`
                                                : 'Empty slot'}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })()
      ) : (
        /* Student Roster Table (All Modules Overview) */
        <div className="bg-white border border-[#dedad0] rounded-md overflow-hidden">
          {filteredStudents.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#56585c]">
                {dashboard?.students.length === 0
                  ? 'No students have joined this class yet. Share join code '
                  : 'No students matched your current filter.'}
                {dashboard?.students.length === 0 && (
                  <>
                    <strong className="font-mono text-[#17181a]">
                      {dashboard.classInfo.joinCode}
                    </strong>{' '}
                    with your students so they can connect using their{' '}
                    <span className="font-mono">@mytools2go.ca</span> school login.
                  </>
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#e6e2d6] border-b-[1.5px] border-[#17181a] font-mono text-xs uppercase tracking-wider">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Completion</th>
                    <th className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedModule('m1')}
                        className="underline decoration-dotted hover:text-[#1f4e5f] uppercase"
                        title="View student data for Module 01"
                      >
                        01 · Personalities
                      </button>
                    </th>
                    <th className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedModule('m2')}
                        className="underline decoration-dotted hover:text-[#1f4e5f] uppercase"
                        title="View student data for Module 02"
                      >
                        02 · Maps
                      </button>
                    </th>
                    <th className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedModule('m3')}
                        className="underline decoration-dotted hover:text-[#1f4e5f] uppercase"
                        title="View student data for Module 03"
                      >
                        03 · Timeline
                      </button>
                    </th>
                    <th className="py-3 px-4 text-right">Total Score</th>
                    <th className="py-3 px-4">1st / 2nd / 3rd / &gt;3 (pts)</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#dedad0]">
                  {filteredStudents.map((stu) => {
                    const isSelected = selectedStudent?.studentId === stu.studentId;
                    const stuInsights = aggregateInsights([
                      stu.progress.m1.insights,
                      stu.progress.m2.insights,
                      stu.progress.m3.insights,
                    ]);
                    const signal = getAccuracySignal(stuInsights);
                    return (
                      <tr
                        key={stu.studentId}
                        className={isSelected ? 'bg-[#f5e6c4]/50' : 'hover:bg-[#f1efe8]'}
                      >
                        <td className="py-3 px-4">
                          <strong className="text-[#17181a] block">{stu.fullName}</strong>
                          <span className="font-mono text-xs text-[#56585c]">
                            {stu.email}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-mono text-xs font-medium px-2 py-0.5 rounded-xs ${
                              stu.completedCount === 3
                                ? 'bg-[#e6f2ec] text-[#2b6e52]'
                                : stu.completedCount > 0
                                  ? 'bg-[#f5e6c4] text-[#785008]'
                                  : 'bg-[#f1efe8] text-[#56585c]'
                            }`}
                          >
                            {stu.completionPct}% ({stu.completedCount}/3)
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {stu.progress.m1.completed
                            ? `${stu.progress.m1.insights.attemptScore}/30 (${stu.progress.m1.insights.attemptPct}%)`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {stu.progress.m2.completed
                            ? `${stu.progress.m2.insights.attemptScore}/18 (${stu.progress.m2.insights.attemptPct}%)`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {stu.progress.m3.completed
                            ? `${stu.progress.m3.insights.attemptScore}/21 (${stu.progress.m3.insights.attemptPct}%)`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {stu.attemptScore}/{stu.maxAttemptScore} ({stu.avgPct}%)
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs tabular-nums text-[#17181a] whitespace-nowrap">
                            <span className="text-[#2b6e52] font-semibold">
                              {stuInsights.firstAttemptScore}
                            </span>
                            {' / '}
                            <span className="text-[#785008] font-semibold">
                              {stuInsights.secondAttemptScore}
                            </span>
                            {' / '}
                            <span className="text-[#1f4e5f] font-semibold">
                              {stuInsights.thirdAttemptScore}
                            </span>
                            {' / '}
                            <span className="text-[#b42318]">
                              0 ({stuInsights.overThreeTryCorrect})
                            </span>
                          </div>
                          <span
                            className={`inline-block mt-1 font-mono text-[10px] font-medium px-1.5 py-0.5 rounded-xs ${signal.toneClass}`}
                          >
                            {signal.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedStudent(isSelected ? null : stu)
                            }
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-[#f1efe8] text-[#17181a] hover:bg-[#e6e2d6]"
                          >
                            {isSelected ? 'Close' : 'Inspect'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Selected Student Detail Panel */}
      {selectedStudent && dashboard && (
        <div className="bg-white border border-[#dedad0] rounded-md p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dedad0] pb-4">
            <div>
              <h3 className="font-headline text-xl font-semibold text-[#17181a]">
                {selectedStudent.fullName}
              </h3>
              <p className="font-mono text-xs text-[#56585c] mt-0.5">
                {selectedStudent.email} · Attempt Score:{' '}
                {selectedStudent.attemptScore}/{selectedStudent.maxAttemptScore} pts · Certificate:{' '}
                {selectedStudent.certUnlocked ? 'Unlocked' : 'In Progress'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadStudentGoogleSheetsXlsx(
                    {
                      id: selectedStudent.studentId,
                      email: selectedStudent.email,
                      fullName: selectedStudent.fullName,
                      role: 'student',
                      createdAt: selectedStudent.joinedAt,
                    },
                    [
                      {
                        classId: dashboard.classInfo.id,
                        className: dashboard.classInfo.className,
                        subject: dashboard.classInfo.subject,
                        joinCode: dashboard.classInfo.joinCode,
                        teacherName: dashboard.classInfo.teacherName,
                        teacherEmail: dashboard.classInfo.teacherEmail,
                        joinedAt: selectedStudent.joinedAt,
                      },
                    ],
                    selectedStudent.progress
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#e6f2ec] text-[#2b6e52] hover:opacity-90"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Student Sheet (.xlsx)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadStudentPdf(
                    {
                      id: selectedStudent.studentId,
                      email: selectedStudent.email,
                      fullName: selectedStudent.fullName,
                      role: 'student',
                      createdAt: selectedStudent.joinedAt,
                    },
                    [
                      {
                        classId: dashboard.classInfo.id,
                        className: dashboard.classInfo.className,
                        subject: dashboard.classInfo.subject,
                        joinCode: dashboard.classInfo.joinCode,
                        teacherName: dashboard.classInfo.teacherName,
                        teacherEmail: dashboard.classInfo.teacherEmail,
                        joinedAt: selectedStudent.joinedAt,
                      },
                    ],
                    selectedStudent.progress
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#f1efe8] text-[#17181a] hover:bg-[#e6e2d6]"
              >
                <FileText className="w-3.5 h-3.5" />
                Student PDF
              </button>
              <button
                type="button"
                onClick={() => handleRemoveStudent(selectedStudent.studentId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded text-[#b42318] hover:bg-[#fdeceb]"
              >
                <UserMinus className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          </div>

          {(() => {
            const agg = aggregateInsights([
              selectedStudent.progress.m1.insights,
              selectedStudent.progress.m2.insights,
              selectedStudent.progress.m3.insights,
            ]);
            const sig = getAccuracySignal(agg);
            return (
              <div className="bg-[#faf9f5] border border-[#dedad0] rounded p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                      OVERALL ATTEMPT SCORE BREAKDOWN (3 / 2 / 1 / 0 RUBRIC)
                    </span>
                    <div className="font-headline text-lg font-semibold text-[#17181a]">
                      {agg.attemptScore} / {agg.maxAttemptScore} pts ({agg.attemptPct}%) ·{' '}
                      {agg.checkCount} Total Checks
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs font-medium px-2.5 py-1 rounded-xs ${sig.toneClass}`}
                  >
                    {sig.label}
                  </span>
                </div>
                <AttemptInsightStrip insights={agg} />
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                id: 'm1' as const,
                title: '01 · Main Personalities',
                st: selectedStudent.progress.m1,
              },
              {
                id: 'm2' as const,
                title: '02 · Maps & Battle Theaters',
                st: selectedStudent.progress.m2,
              },
              {
                id: 'm3' as const,
                title: '03 · Timeline Sequencing',
                st: selectedStudent.progress.m3,
              },
            ].map((item) => {
              const modSignal = getAccuracySignal(item.st.insights);
              return (
                <div
                  key={item.title}
                  className="bg-[#faf9f5] border border-[#dedad0] rounded p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedModule(item.id)}
                      className="text-left text-sm font-semibold text-[#17181a] hover:text-[#1f4e5f] underline decoration-dotted"
                    >
                      {item.title}
                    </button>
                    <span
                      className={`font-mono text-[10px] font-medium px-1.5 py-0.5 rounded-xs shrink-0 ${modSignal.toneClass}`}
                    >
                      {modSignal.label}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-[#56585c] tabular-nums">
                    <div>
                      Attempt Score:{' '}
                      <span className="font-mono font-semibold text-[#17181a]">
                        {item.st.insights.attemptScore} / {item.st.insights.maxAttemptScore} pts (
                        {item.st.insights.attemptPct}%)
                      </span>
                    </div>
                    <div>
                      Items Matched:{' '}
                      <span className="font-mono font-semibold text-[#17181a]">
                        {item.st.score} / {item.st.total} ({item.st.pct}%)
                      </span>
                    </div>
                    <div>
                      Stars:{' '}
                      <span className="font-mono font-semibold text-[#785008]">
                        {item.st.stars} / 3 ★
                      </span>
                      {item.st.insights.resetCount > 0 && (
                        <span className="ml-2 font-mono text-[#56585c]">
                          · Resets: {item.st.insights.resetCount}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#dedad0]">
                    <AttemptInsightStrip insights={item.st.insights} compact />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
