import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  db,
  OperationType,
  handleFirestoreError,
  formatFirestoreErrorForUI,
} from '../lib/firebase';
import {
  UserPreferences,
  Student,
  AttendanceRecord,
  TuitionPayment,
  SalahDayRecord,
  GymWorkoutPlan,
  TaskItem,
  QuickNote,
  ShoppingItem,
  ProjectItem,
  TransactionItem,
  NotificationPreferences,
  CloudSyncStatus,
} from '../types';
import {
  CANONICAL_STORAGE_KEY,
  DEFAULT_GYM_PLAN,
  DEFAULT_PREFERENCES,
  FullPersistedState,
  idbGet,
  idbSet,
  loadFromLocalStorageWithMigration,
} from './storageService';

// ===============================================================
// Blueprint-Synchronized Sanitization & Normalization Helpers
// ===============================================================

function nowIso(): string {
  return new Date().toISOString();
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeDocId(raw: string, prefix = 'rec'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : `${prefix}-${Date.now()}`;
}

function normalizeDateStr(val: unknown): string {
  if (typeof val === 'string' && val.trim().length >= 8 && val.trim().length <= 32) {
    return val.trim();
  }
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function normalizeTimestampStr(val: unknown, fallback?: string): string {
  if (typeof val === 'string' && val.trim().length >= 10 && val.trim().length <= 40) {
    return val.trim();
  }
  return fallback || nowIso();
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

// ===============================================================
// Document Payload Builders (matching firestore.rules exactly)
// ===============================================================

let pendingRegistrationName: string | null = null;

export function setPendingRegistrationName(name: string | null): void {
  pendingRegistrationName = name && name.trim() ? name.trim().slice(0, 120) : null;
}

export function getPendingRegistrationName(): string | null {
  return pendingRegistrationName;
}

export function toUserProfileDoc(user: User, existingCreatedAt?: string) {
  const ts = nowIso();
  const resolvedName =
    user.displayName || pendingRegistrationName || user.email?.split('@')[0] || 'Explorer';
  return stripUndefined({
    uid: user.uid,
    email: clampStr(user.email || '', 254),
    displayName: clampStr(resolvedName, 120),
    photoURL: user.photoURL ? clampStr(user.photoURL, 1024) : undefined,
    createdAt: normalizeTimestampStr(existingCreatedAt, ts),
    updatedAt: ts,
  });
}

export function toStudentDoc(userId: string, s: Student) {
  const ts = nowIso();
  const id = sanitizeDocId(s.id, 's');
  return stripUndefined({
    id,
    userId,
    name: clampStr(s.name || 'Student', 120, 'Student') || 'Student',
    initials: clampStr(s.initials || 'ST', 4, 'ST') || 'ST',
    gradeOrClass: clampStr(s.gradeOrClass || '', 80),
    school: s.school ? clampStr(s.school, 150) : undefined,
    phone: s.phone ? clampStr(s.phone, 40) : undefined,
    subjects: Array.isArray(s.subjects) ? s.subjects.slice(0, 20).map(x => clampStr(x, 80)) : [],
    monthlyTarget: clampNum(s.monthlyTarget, 0, 100, 16),
    monthlyFee: clampNum(s.monthlyFee, 0, 1000000, 0),
    preferredDays: Array.isArray(s.preferredDays) ? s.preferredDays.slice(0, 7).map(x => clampStr(x, 20)) : [],
    notes: s.notes ? clampStr(s.notes, 2000) : undefined,
    paymentStatus: (['Paid', 'Pending', 'Partial'].includes(s.paymentStatus) ? s.paymentStatus : 'Pending') as Student['paymentStatus'],
    dueAmount: clampNum(s.dueAmount, 0, 1000000, 0),
    rescheduledCount: s.rescheduledCount !== undefined ? clampNum(s.rescheduledCount, 0, 10000, 0) : undefined,
    attendanceRate: s.attendanceRate !== undefined ? clampNum(s.attendanceRate, 0, 100, 100) : undefined,
    nextSessionTime: s.nextSessionTime ? clampStr(s.nextSessionTime, 40) : undefined,
    parentName: s.parentName ? clampStr(s.parentName, 120) : undefined,
    parentPhone: s.parentPhone ? clampStr(s.parentPhone, 40) : undefined,
    altPhone: s.altPhone ? clampStr(s.altPhone, 40) : undefined,
    address: s.address ? clampStr(s.address, 300) : undefined,
    targetFee: s.targetFee !== undefined ? clampNum(s.targetFee, 0, 1000000, 0) : undefined,
    createdAt: normalizeTimestampStr(s.createdAt, ts),
    updatedAt: ts,
  });
}

export function toAttendanceDoc(userId: string, a: AttendanceRecord) {
  const ts = nowIso();
  const id = sanitizeDocId(a.id, 'att');
  return stripUndefined({
    id,
    userId,
    date: normalizeDateStr(a.date),
    studentId: sanitizeDocId(a.studentId, 's'),
    status: (['completed', 'missed', 'rescheduled', 'unmarked'].includes(a.status) ? a.status : 'completed') as AttendanceRecord['status'],
    topic: a.topic ? clampStr(a.topic, 250) : undefined,
    time: a.time ? clampStr(a.time, 40) : undefined,
    rescheduledToDate: a.rescheduledToDate ? clampStr(a.rescheduledToDate, 32) : undefined,
    createdAt: normalizeTimestampStr(a.createdAt, ts),
    updatedAt: ts,
  });
}

export function toPaymentDoc(userId: string, p: TuitionPayment) {
  const ts = nowIso();
  const id = sanitizeDocId(p.id, 'p');
  return stripUndefined({
    id,
    userId,
    studentId: sanitizeDocId(p.studentId, 's'),
    studentName: p.studentName ? clampStr(p.studentName, 120) : undefined,
    amount: clampNum(p.amount, 0, 10000000, 0),
    paymentDate: normalizeDateStr(p.paymentDate),
    month: clampStr(p.month || 'Current Month', 40, 'Current Month') || 'Current Month',
    status: (['Paid', 'Partial'].includes(p.status) ? p.status : 'Paid') as TuitionPayment['status'],
    method: p.method ? clampStr(p.method, 60) : undefined,
    notes: p.notes ? clampStr(p.notes, 500) : undefined,
    createdAt: normalizeTimestampStr(p.createdAt, ts),
    updatedAt: ts,
  });
}

export function toGymRecordDoc(userId: string, date: string, completed: boolean, existingCreatedAt?: string) {
  const ts = nowIso();
  const id = sanitizeDocId(normalizeDateStr(date), 'gym');
  return stripUndefined({
    id,
    userId,
    date: normalizeDateStr(date),
    completed: Boolean(completed),
    createdAt: normalizeTimestampStr(existingCreatedAt, ts),
    updatedAt: ts,
  });
}

export function toWorkoutPlanDoc(userId: string, plan: GymWorkoutPlan) {
  const ts = nowIso();
  const id = sanitizeDocId(plan.id, 'plan');
  return stripUndefined({
    id,
    userId,
    title: clampStr(plan.title || 'Workout Plan', 150, 'Workout Plan') || 'Workout Plan',
    focus: clampStr(plan.focus || '', 200),
    restTimerSeconds: clampNum(plan.restTimerSeconds, 0, 3600, 90),
    exercises: Array.isArray(plan.exercises) ? plan.exercises.slice(0, 50) : [],
    createdAt: normalizeTimestampStr(plan.createdAt, ts),
    updatedAt: ts,
  });
}

export function toTaskDoc(userId: string, t: TaskItem) {
  const ts = nowIso();
  const id = sanitizeDocId(t.id, 't');
  return stripUndefined({
    id,
    userId,
    title: clampStr(t.title || 'Task', 300, 'Task') || 'Task',
    description: t.description ? clampStr(t.description, 2000) : undefined,
    completed: Boolean(t.completed),
    priority: (['High', 'Medium', 'Low'].includes(t.priority) ? t.priority : 'Medium') as TaskItem['priority'],
    category: (['Uni', 'Tuition', 'Health', 'Personal', 'Work'].includes(t.category) ? t.category : 'Personal') as TaskItem['category'],
    dueDate: normalizeDateStr(t.dueDate),
    dueTime: t.dueTime ? clampStr(t.dueTime, 40) : undefined,
    period: (['daily', 'weekly', 'monthly'].includes(t.period) ? t.period : 'daily') as TaskItem['period'],
    completedAt: t.completedAt ? clampStr(t.completedAt, 64) : undefined,
    carriedFromId: t.carriedFromId ? sanitizeDocId(t.carriedFromId, 't') : undefined,
    createdAt: normalizeTimestampStr(t.createdAt, ts),
    updatedAt: ts,
  });
}

export function toProjectDoc(userId: string, p: ProjectItem) {
  const ts = nowIso();
  const id = sanitizeDocId(p.id, 'pr');
  return stripUndefined({
    id,
    userId,
    title: clampStr(p.title || 'Project', 150, 'Project') || 'Project',
    description: clampStr(p.description || '', 2000),
    status: (['In Progress', 'Completed', 'On Hold', 'Not Started'].includes(p.status) ? p.status : 'In Progress') as ProjectItem['status'],
    progress: clampNum(p.progress, 0, 100, 0),
    nextVector: clampStr(p.nextVector || '', 300),
    milestones: Array.isArray(p.milestones) ? p.milestones.slice(0, 100) : [],
    repoUrl: p.repoUrl ? clampStr(p.repoUrl, 500) : undefined,
    docUrl: p.docUrl ? clampStr(p.docUrl, 500) : undefined,
    createdAt: normalizeTimestampStr(p.createdAt, ts),
    updatedAt: ts,
  });
}

export function toQuickNoteDoc(userId: string, n: QuickNote) {
  const ts = nowIso();
  const id = sanitizeDocId(n.id, 'n');
  return stripUndefined({
    id,
    userId,
    content: clampStr(n.content || 'Note', 5000, 'Note') || 'Note',
    tags: Array.isArray(n.tags) ? n.tags.slice(0, 20).map(x => clampStr(x, 40)) : [],
    createdAt: normalizeTimestampStr(n.createdAt, ts),
    updatedAt: ts,
  });
}

export function toShoppingItemDoc(userId: string, item: ShoppingItem) {
  const ts = nowIso();
  const id = sanitizeDocId(item.id, 'b');
  return stripUndefined({
    id,
    userId,
    title: clampStr(item.title || 'Item', 200, 'Item') || 'Item',
    note: item.note ? clampStr(item.note, 500) : undefined,
    price: clampNum(item.price, 0, 100000000, 0),
    completed: Boolean(item.completed),
    createdAt: normalizeTimestampStr(item.createdAt, ts),
    updatedAt: ts,
  });
}

export function toTransactionDoc(userId: string, tx: TransactionItem) {
  const ts = nowIso();
  const id = sanitizeDocId(tx.id, 'tx');
  return stripUndefined({
    id,
    userId,
    type: (tx.type === 'income' || tx.type === 'expense' ? tx.type : 'expense') as TransactionItem['type'],
    amount: clampNum(tx.amount, 0, 100000000, 0),
    category: clampStr(tx.category || 'General', 80, 'General') || 'General',
    date: normalizeDateStr(tx.date),
    description: tx.description ? clampStr(tx.description, 500) : undefined,
    paymentMethod: tx.paymentMethod ? clampStr(tx.paymentMethod, 60) : undefined,
    isLegacyTuition: tx.isLegacyTuition !== undefined ? Boolean(tx.isLegacyTuition) : undefined,
    createdAt: normalizeTimestampStr(tx.createdAt, ts),
    updatedAt: ts,
  });
}

export function toSalahRecordDoc(userId: string, r: SalahDayRecord) {
  const ts = nowIso();
  const dateStr = normalizeDateStr(r.date);
  const id = sanitizeDocId(dateStr, 'salah');
  return stripUndefined({
    id,
    userId,
    date: dateStr,
    fajr: Boolean(r.fajr),
    dhuhr: Boolean(r.dhuhr),
    asr: Boolean(r.asr),
    maghrib: Boolean(r.maghrib),
    isha: Boolean(r.isha),
    createdAt: normalizeTimestampStr(r.createdAt, ts),
    updatedAt: ts,
  });
}

export function toSettingDoc(
  userId: string,
  settingId: 'preferences' | 'notifications' | 'gymConfig' | 'migration' | 'aiState',
  payload: Record<string, any>
) {
  return stripUndefined({
    ...payload,
    id: settingId,
    userId,
    updatedAt: nowIso(),
  });
}

// ===============================================================
// Local Data Detection & Verified Cloud Migration
// ===============================================================

const LEGACY_PREFIXES = [
  'aetheris_os_state_v2',
  'aetheris_os_state_v1',
  'aetheris_os_state',
  'aetheris_state',
  'aetheris',
];

export interface DetectedLocalSnapshot {
  hasMeaningfulData: boolean;
  state: Partial<FullPersistedState>;
  recordCount: number;
}

export async function detectExistingLocalData(): Promise<DetectedLocalSnapshot> {
  const local = loadFromLocalStorageWithMigration();
  const idb = await idbGet<Partial<FullPersistedState>>('root_state');

  const pickArr = <T,>(a?: T[], b?: T[]): T[] => {
    if (a && a.length > 0) return a;
    if (b && b.length > 0) return b;
    return [];
  };

  const students = pickArr(idb?.students, local.students);
  const attendance = pickArr(idb?.attendance, local.attendance);
  const payments = pickArr(idb?.payments, local.payments);
  const tasks = pickArr(idb?.tasks, local.tasks);
  const notes = pickArr(idb?.notes, local.notes);
  const shoppingList = pickArr(idb?.shoppingList, local.shoppingList);
  const projects = pickArr(idb?.projects, local.projects);
  const transactions = pickArr(idb?.transactions, local.transactions);

  const salahRecords: Record<string, SalahDayRecord> =
    idb?.salahRecords && Object.keys(idb.salahRecords).length > 0
      ? idb.salahRecords
      : local.salahRecords || {};

  const gymLogs: Record<string, boolean> =
    idb?.gymLogs && Object.keys(idb.gymLogs).length > 0
      ? idb.gymLogs
      : local.gymLogs || {};

  const workoutPlans: GymWorkoutPlan[] =
    idb?.workoutPlans && idb.workoutPlans.length > 0
      ? idb.workoutPlans
      : local.workoutPlans && local.workoutPlans.length > 0
      ? local.workoutPlans
      : [];

  const preferences =
    idb?.preferences?.onboardingCompleted
      ? { ...DEFAULT_PREFERENCES, ...idb.preferences }
      : local.preferences?.onboardingCompleted
      ? { ...DEFAULT_PREFERENCES, ...local.preferences }
      : idb?.preferences || local.preferences;

  const notificationPreferences =
    idb?.notificationPreferences || local.notificationPreferences;

  const gymGoal = idb?.gymGoal ?? local.gymGoal;
  const activeWorkoutPlanId = idb?.activeWorkoutPlanId ?? local.activeWorkoutPlanId;
  const geminiSuggestionDismissedUntil =
    idb?.geminiSuggestionDismissedUntil ?? local.geminiSuggestionDismissedUntil;

  // Check if salahRecords actually contains marked prayers (not just auto-created empty today entry)
  const hasMarkedSalah = Object.values(salahRecords).some(
    s => s && (s.fajr || s.dhuhr || s.asr || s.maghrib || s.isha)
  );
  const hasGymLogs = Object.values(gymLogs).some(Boolean);
  const hasCustomWorkout = workoutPlans.some(
    p => p.id !== DEFAULT_GYM_PLAN.id || p.exercises.some(e => e.completed)
  );

  const recordCount =
    students.length +
    attendance.length +
    payments.length +
    tasks.length +
    notes.length +
    shoppingList.length +
    projects.length +
    transactions.length +
    Object.keys(salahRecords).length +
    Object.keys(gymLogs).length;

  const hasMeaningfulData = Boolean(
    students.length > 0 ||
      attendance.length > 0 ||
      payments.length > 0 ||
      tasks.length > 0 ||
      notes.length > 0 ||
      shoppingList.length > 0 ||
      projects.length > 0 ||
      transactions.length > 0 ||
      hasMarkedSalah ||
      hasGymLogs ||
      hasCustomWorkout ||
      preferences?.onboardingCompleted
  );

  return {
    hasMeaningfulData,
    recordCount,
    state: {
      preferences,
      salahRecords,
      students,
      attendance,
      payments,
      gymGoal,
      gymLogs,
      workoutPlans,
      activeWorkoutPlanId,
      tasks,
      notes,
      shoppingList,
      projects,
      transactions,
      notificationPreferences,
      geminiSuggestionDismissedUntil,
    },
  };
}

/**
 * Clears unauthenticated local working storage keys ONLY AFTER cloud migration has been verified.
 * Also called during explicit logout to guarantee next user on device cannot access private data.
 */
export function clearLocalUnscopedWorkingStorage(): void {
  if (typeof window === 'undefined') return;
  const suffixes = [
    'prefs',
    'salah',
    'students',
    'attendance',
    'payments',
    'gym_goal',
    'gym_logs',
    'workout_plans',
    'active_workout_plan_id',
    'tasks',
    'notes',
    'shopping',
    'projects',
    'transactions',
    'notifications',
    'ai_dismissed_until',
  ];

  for (const prefix of LEGACY_PREFIXES) {
    for (const suffix of suffixes) {
      try {
        localStorage.removeItem(`${prefix}_${suffix}`);
      } catch {
        // Ignore storage restrictions
      }
    }
  }
  try {
    localStorage.removeItem('aetheris_last_morning_notification');
    localStorage.removeItem('aetheris_last_evening_notification');
    localStorage.removeItem('aetheris_onboarding_draft_v2');
  } catch {
    // Ignore
  }
  idbSet('root_state', null);
  idbSet('gemini_dismissed_until', null);
}

interface BatchWriteOp {
  ref: ReturnType<typeof doc>;
  data: Record<string, any>;
}

async function commitInChunks(ops: BatchWriteOp[]): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
}

export interface MigrationResult {
  performed: boolean;
  verified: boolean;
  migratedCount: number;
  error?: string;
}

/**
 * Ensures the user profile document exists, checks for un-migrated local records,
 * idempotently uploads them under users/{userId}/..., verifies read-back from Firestore,
 * and marks migration complete ONLY after verification passes.
 */
export async function ensureProfileAndMigrateLocalData(user: User): Promise<MigrationResult> {
  const uid = user.uid;

  try {
    // 1. Ensure user profile doc exists in Firestore
    const userDocRef = doc(db, 'users', uid);
    const existingProfile = await getDoc(userDocRef);
    const existingCreatedAt = existingProfile.exists()
      ? (existingProfile.data()?.createdAt as string | undefined)
      : undefined;
    await setDoc(userDocRef, toUserProfileDoc(user, existingCreatedAt));

    // 2. Check if this device's local data has already been verified migrated for this user
    const localVerifiedFlag =
      typeof window !== 'undefined' &&
      localStorage.getItem(`aetheris_cloud_migrated_${uid}`) === 'verified';

    const localDetected = await detectExistingLocalData();

    if (!localDetected.hasMeaningfulData || localVerifiedFlag) {
      // Ensure default preferences carry the user's registration name if preferences doc doesn't exist yet
      const prefRef = doc(db, 'users', uid, 'settings', 'preferences');
      const existingPref = await getDoc(prefRef);
      if (!existingPref.exists()) {
        await setDoc(
          prefRef,
          toSettingDoc(uid, 'preferences', {
            ...DEFAULT_PREFERENCES,
            name: user.displayName || pendingRegistrationName || user.email?.split('@')[0] || '',
          })
        );
      }
      pendingRegistrationName = null;
      return { performed: false, verified: true, migratedCount: 0 };
    }

    // 3. Check existing cloud docs in each collection to prevent overwriting or duplicating
    const collectionKeys = [
      'students',
      'attendance',
      'payments',
      'gymRecords',
      'workoutPlans',
      'tasks',
      'projects',
      'quickNotes',
      'shoppingList',
      'transactions',
      'salahRecords',
    ] as const;

    const existingIdsByCol: Record<string, Set<string>> = {};
    for (const colName of collectionKeys) {
      const snap = await getDocs(collection(db, 'users', uid, colName));
      existingIdsByCol[colName] = new Set(snap.docs.map(d => d.id));
    }

    const ops: BatchWriteOp[] = [];
    const expectedCheck: { col: string; id: string }[] = [];
    const st = localDetected.state;

    for (const s of st.students || []) {
      const docData = toStudentDoc(uid, s);
      if (!existingIdsByCol.students.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'students', docData.id), data: docData });
        expectedCheck.push({ col: 'students', id: docData.id });
      }
    }

    for (const a of st.attendance || []) {
      const docData = toAttendanceDoc(uid, a);
      if (!existingIdsByCol.attendance.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'attendance', docData.id), data: docData });
        expectedCheck.push({ col: 'attendance', id: docData.id });
      }
    }

    for (const p of st.payments || []) {
      const docData = toPaymentDoc(uid, p);
      if (!existingIdsByCol.payments.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'payments', docData.id), data: docData });
        expectedCheck.push({ col: 'payments', id: docData.id });
      }
    }

    for (const [dateKey, completed] of Object.entries(st.gymLogs || {})) {
      const docData = toGymRecordDoc(uid, dateKey, completed);
      if (!existingIdsByCol.gymRecords.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'gymRecords', docData.id), data: docData });
        expectedCheck.push({ col: 'gymRecords', id: docData.id });
      }
    }

    const plansToMigrate =
      st.workoutPlans && st.workoutPlans.length > 0 ? st.workoutPlans : [DEFAULT_GYM_PLAN];
    for (const plan of plansToMigrate) {
      const docData = toWorkoutPlanDoc(uid, plan);
      if (!existingIdsByCol.workoutPlans.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'workoutPlans', docData.id), data: docData });
        expectedCheck.push({ col: 'workoutPlans', id: docData.id });
      }
    }

    for (const t of st.tasks || []) {
      const docData = toTaskDoc(uid, t);
      if (!existingIdsByCol.tasks.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'tasks', docData.id), data: docData });
        expectedCheck.push({ col: 'tasks', id: docData.id });
      }
    }

    for (const pr of st.projects || []) {
      const docData = toProjectDoc(uid, pr);
      if (!existingIdsByCol.projects.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'projects', docData.id), data: docData });
        expectedCheck.push({ col: 'projects', id: docData.id });
      }
    }

    for (const n of st.notes || []) {
      const docData = toQuickNoteDoc(uid, n);
      if (!existingIdsByCol.quickNotes.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'quickNotes', docData.id), data: docData });
        expectedCheck.push({ col: 'quickNotes', id: docData.id });
      }
    }

    for (const item of st.shoppingList || []) {
      const docData = toShoppingItemDoc(uid, item);
      if (!existingIdsByCol.shoppingList.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'shoppingList', docData.id), data: docData });
        expectedCheck.push({ col: 'shoppingList', id: docData.id });
      }
    }

    for (const tx of st.transactions || []) {
      const docData = toTransactionDoc(uid, tx);
      if (!existingIdsByCol.transactions.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'transactions', docData.id), data: docData });
        expectedCheck.push({ col: 'transactions', id: docData.id });
      }
    }

    for (const sr of Object.values(st.salahRecords || {})) {
      if (!sr || !sr.date) continue;
      const docData = toSalahRecordDoc(uid, sr);
      if (!existingIdsByCol.salahRecords.has(docData.id)) {
        ops.push({ ref: doc(db, 'users', uid, 'salahRecords', docData.id), data: docData });
        expectedCheck.push({ col: 'salahRecords', id: docData.id });
      }
    }

    // Settings documents (only write if not already saved in Firestore)
    const prefRef = doc(db, 'users', uid, 'settings', 'preferences');
    const existingPref = await getDoc(prefRef);
    if (!existingPref.exists() && st.preferences) {
      ops.push({
        ref: prefRef,
        data: toSettingDoc(uid, 'preferences', {
          ...DEFAULT_PREFERENCES,
          ...st.preferences,
          name: st.preferences.name || user.displayName || user.email?.split('@')[0] || 'Explorer',
        }),
      });
    }

    const notifRef = doc(db, 'users', uid, 'settings', 'notifications');
    const existingNotif = await getDoc(notifRef);
    if (!existingNotif.exists() && st.notificationPreferences) {
      ops.push({
        ref: notifRef,
        data: toSettingDoc(uid, 'notifications', st.notificationPreferences),
      });
    }

    const gymCfgRef = doc(db, 'users', uid, 'settings', 'gymConfig');
    const existingGymCfg = await getDoc(gymCfgRef);
    if (!existingGymCfg.exists()) {
      ops.push({
        ref: gymCfgRef,
        data: toSettingDoc(uid, 'gymConfig', {
          gymGoal: st.gymGoal ?? st.preferences?.weeklyGymTarget ?? 4,
          activeWorkoutPlanId: st.activeWorkoutPlanId || DEFAULT_GYM_PLAN.id,
        }),
      });
    }

    if (st.geminiSuggestionDismissedUntil) {
      const aiRef = doc(db, 'users', uid, 'settings', 'aiState');
      const existingAi = await getDoc(aiRef);
      if (!existingAi.exists()) {
        ops.push({
          ref: aiRef,
          data: toSettingDoc(uid, 'aiState', {
            geminiSuggestionDismissedUntil: st.geminiSuggestionDismissedUntil,
          }),
        });
      }
    }

    // 4. Commit migration batch writes
    if (ops.length > 0) {
      await commitInChunks(ops);
    }

    // 5. Verify uploaded records can be read back from Firestore
    const verifiedCols = new Set(expectedCheck.map(x => x.col));
    for (const colName of verifiedCols) {
      const verifySnap = await getDocs(collection(db, 'users', uid, colName));
      const cloudIds = new Set(verifySnap.docs.map(d => d.id));
      const expectedForCol = expectedCheck.filter(x => x.col === colName);
      for (const item of expectedForCol) {
        if (!cloudIds.has(item.id)) {
          throw new Error(`Verification failed: ${colName}/${item.id} not readable after upload.`);
        }
      }
    }

    // Also verify preferences readable
    const prefCheck = await getDoc(prefRef);
    if (!prefCheck.exists() && st.preferences) {
      throw new Error('Verification failed: settings/preferences not readable after upload.');
    }

    // 6. Mark migration completed ONLY after verification succeeds
    const migrationRef = doc(db, 'users', uid, 'settings', 'migration');
    await setDoc(
      migrationRef,
      toSettingDoc(uid, 'migration', {
        completed: true,
        verifiedAt: nowIso(),
        migratedCount: ops.length,
        source: CANONICAL_STORAGE_KEY,
      })
    );

    if (typeof window !== 'undefined') {
      localStorage.setItem(`aetheris_cloud_migrated_${uid}`, 'verified');
    }

    // Safe cleanup of legacy unauthenticated working cache AFTER verification
    clearLocalUnscopedWorkingStorage();
    pendingRegistrationName = null;

    return {
      performed: ops.length > 0,
      verified: true,
      migratedCount: ops.length,
    };
  } catch (err) {
    console.error('[Aetheris Cloud Migration] Failed (local data preserved):', err);
    return {
      performed: false,
      verified: false,
      migratedCount: 0,
      error: formatFirestoreErrorForUI(err),
    };
  }
}

// ===============================================================
// Real-Time Firestore Subscription Engine
// ===============================================================

export interface CloudSyncCallbacks {
  onStudents: (items: Student[]) => void;
  onAttendance: (items: AttendanceRecord[]) => void;
  onPayments: (items: TuitionPayment[]) => void;
  onGymLogs: (logs: Record<string, boolean>) => void;
  onWorkoutPlans: (plans: GymWorkoutPlan[]) => void;
  onTasks: (items: TaskItem[]) => void;
  onProjects: (items: ProjectItem[]) => void;
  onNotes: (items: QuickNote[]) => void;
  onShoppingList: (items: ShoppingItem[]) => void;
  onTransactions: (items: TransactionItem[]) => void;
  onSalahRecords: (records: Record<string, SalahDayRecord>) => void;
  onPreferences: (prefs: UserPreferences) => void;
  onNotificationPreferences: (notif: NotificationPreferences) => void;
  onGymConfig: (cfg: { gymGoal: number; activeWorkoutPlanId: string }) => void;
  onAiState: (dismissedUntil: number | null) => void;
  onInitialHydrationComplete: () => void;
  onSyncStatusChange: (status: CloudSyncStatus) => void;
  onSyncError: (msg: string) => void;
}

export function subscribeToUserCloudData(
  user: User,
  cb: CloudSyncCallbacks
): Unsubscribe {
  const uid = user.uid;
  const loadedKeys = new Set<string>();
  const pendingWritesByKey = new Map<string, boolean>();
  const totalStreams = 12;
  let initialDone = false;

  const markStreamReady = (key: string, hasPendingWrites: boolean) => {
    loadedKeys.add(key);
    pendingWritesByKey.set(key, hasPendingWrites);

    if (!initialDone && loadedKeys.size >= totalStreams) {
      initialDone = true;
      cb.onInitialHydrationComplete();
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      cb.onSyncStatusChange('offline');
    } else if (Array.from(pendingWritesByKey.values()).some(Boolean)) {
      cb.onSyncStatusChange('syncing');
    } else {
      cb.onSyncStatusChange('synced');
    }
  };

  const handleStreamError = (path: string, err: unknown) => {
    cb.onSyncStatusChange('error');
    cb.onSyncError(formatFirestoreErrorForUI(err));
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch {
      // Already logged structured error; keep listeners resilient rather than crashing unmounted tree
    }
  };

  const unsubs: Unsubscribe[] = [];

  // 1. Students
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'students'),
      { includeMetadataChanges: true },
      snap => {
        const items = snap.docs.map(d => d.data() as Student);
        cb.onStudents(items);
        markStreamReady('students', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/students`, err)
    )
  );

  // 2. Attendance
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'attendance'),
      { includeMetadataChanges: true },
      snap => {
        const items = snap.docs.map(d => d.data() as AttendanceRecord);
        cb.onAttendance(items);
        markStreamReady('attendance', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/attendance`, err)
    )
  );

  // 3. Payments
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'payments'),
      { includeMetadataChanges: true },
      snap => {
        const items = snap.docs.map(d => d.data() as TuitionPayment);
        items.sort((a, b) => (b.createdAt || b.paymentDate).localeCompare(a.createdAt || a.paymentDate));
        cb.onPayments(items);
        markStreamReady('payments', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/payments`, err)
    )
  );

  // 4. Gym Records
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'gymRecords'),
      { includeMetadataChanges: true },
      snap => {
        const logs: Record<string, boolean> = {};
        snap.docs.forEach(d => {
          const data = d.data();
          if (data.date) logs[data.date] = Boolean(data.completed);
        });
        cb.onGymLogs(logs);
        markStreamReady('gymRecords', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/gymRecords`, err)
    )
  );

  // 5. Workout Plans
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'workoutPlans'),
      { includeMetadataChanges: true },
      snap => {
        const plans = snap.docs.map(d => d.data() as GymWorkoutPlan);
        cb.onWorkoutPlans(plans.length > 0 ? plans : [DEFAULT_GYM_PLAN]);
        markStreamReady('workoutPlans', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/workoutPlans`, err)
    )
  );

  // 6. Tasks
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'tasks'),
      { includeMetadataChanges: true },
      snap => {
        const items = snap.docs.map(d => d.data() as TaskItem);
        items.sort((a, b) => (b.createdAt || b.id).localeCompare(a.createdAt || a.id));
        cb.onTasks(items);
        markStreamReady('tasks', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/tasks`, err)
    )
  );

  // 7. Projects
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'projects'),
      { includeMetadataChanges: true },
      snap => {
        const items = snap.docs.map(d => d.data() as ProjectItem);
        items.sort((a, b) => (b.createdAt || b.id).localeCompare(a.createdAt || a.id));
        cb.onProjects(items);
        markStreamReady('projects', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/projects`, err)
    )
  );

  // 8. Quick Notes
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'quickNotes'),
      { includeMetadataChanges: true },
      snap => {
        const items = snap.docs.map(d => d.data() as QuickNote);
        items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        cb.onNotes(items);
        markStreamReady('quickNotes', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/quickNotes`, err)
    )
  );

  // 9. Shopping List
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'shoppingList'),
      { includeMetadataChanges: true },
      snap => {
        const items = snap.docs.map(d => d.data() as ShoppingItem);
        items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        cb.onShoppingList(items);
        markStreamReady('shoppingList', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/shoppingList`, err)
    )
  );

  // 10. Transactions
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'transactions'),
      { includeMetadataChanges: true },
      snap => {
        const items = snap.docs.map(d => d.data() as TransactionItem);
        items.sort((a, b) => (b.createdAt || b.date).localeCompare(a.createdAt || a.date));
        cb.onTransactions(items);
        markStreamReady('transactions', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/transactions`, err)
    )
  );

  // 11. Salah Records
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'salahRecords'),
      { includeMetadataChanges: true },
      snap => {
        const map: Record<string, SalahDayRecord> = {};
        snap.docs.forEach(d => {
          const rec = d.data() as SalahDayRecord;
          if (rec.date) map[rec.date] = rec;
        });
        cb.onSalahRecords(map);
        markStreamReady('salahRecords', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/salahRecords`, err)
    )
  );

  // 12. Settings
  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'settings'),
      { includeMetadataChanges: true },
      snap => {
        snap.docs.forEach(d => {
          const data = d.data();
          if (d.id === 'preferences') {
            cb.onPreferences({
              ...DEFAULT_PREFERENCES,
              name: data.name ?? user.displayName ?? '',
              onboardingCompleted: Boolean(data.onboardingCompleted),
              weeklyGymTarget: Number(data.weeklyGymTarget) || 4,
              prayerReminders: data.prayerReminders !== undefined ? Boolean(data.prayerReminders) : true,
              theme: 'dark',
              enabledSections: Array.isArray(data.enabledSections)
                ? data.enabledSections
                : DEFAULT_PREFERENCES.enabledSections,
            });
          } else if (d.id === 'notifications') {
            cb.onNotificationPreferences({
              enabled: data.enabled !== undefined ? Boolean(data.enabled) : true,
              morningEnabled: data.morningEnabled !== undefined ? Boolean(data.morningEnabled) : true,
              morningTime: data.morningTime || '09:00',
              eveningEnabled: data.eveningEnabled !== undefined ? Boolean(data.eveningEnabled) : true,
              eveningTime: data.eveningTime || '20:00',
              soundEnabled: data.soundEnabled !== undefined ? Boolean(data.soundEnabled) : true,
            });
          } else if (d.id === 'gymConfig') {
            cb.onGymConfig({
              gymGoal: Number(data.gymGoal) || 4,
              activeWorkoutPlanId: data.activeWorkoutPlanId || DEFAULT_GYM_PLAN.id,
            });
          } else if (d.id === 'aiState') {
            cb.onAiState(data.geminiSuggestionDismissedUntil ?? null);
          }
        });
        markStreamReady('settings', snap.metadata.hasPendingWrites);
      },
      err => handleStreamError(`users/${uid}/settings`, err)
    )
  );

  return () => {
    unsubs.forEach(unsub => unsub());
  };
}

// ===============================================================
// Direct Cloud CRUD Writers
// ===============================================================

export async function cloudUpsertStudent(uid: string, student: Student): Promise<void> {
  const payload = toStudentDoc(uid, student);
  const path = `users/${uid}/students/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'students', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteStudentCascade(
  uid: string,
  studentId: string,
  attendanceIds: string[],
  paymentIds: string[]
): Promise<void> {
  const path = `users/${uid}/students/${studentId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'students', sanitizeDocId(studentId, 's')));
    for (const attId of attendanceIds) {
      batch.delete(doc(db, 'users', uid, 'attendance', sanitizeDocId(attId, 'att')));
    }
    for (const payId of paymentIds) {
      batch.delete(doc(db, 'users', uid, 'payments', sanitizeDocId(payId, 'p')));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudReplaceAttendanceForDateStudents(
  uid: string,
  removeIds: string[],
  addRecords: AttendanceRecord[]
): Promise<void> {
  const path = `users/${uid}/attendance`;
  try {
    const batch = writeBatch(db);
    for (const rid of removeIds) {
      batch.delete(doc(db, 'users', uid, 'attendance', sanitizeDocId(rid, 'att')));
    }
    for (const rec of addRecords) {
      const payload = toAttendanceDoc(uid, rec);
      batch.set(doc(db, 'users', uid, 'attendance', payload.id), payload);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteAttendance(uid: string, attendanceId: string): Promise<void> {
  const id = sanitizeDocId(attendanceId, 'att');
  const path = `users/${uid}/attendance/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'attendance', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudUpsertPayment(uid: string, payment: TuitionPayment): Promise<void> {
  const payload = toPaymentDoc(uid, payment);
  const path = `users/${uid}/payments/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'payments', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeletePayment(uid: string, paymentId: string): Promise<void> {
  const id = sanitizeDocId(paymentId, 'p');
  const path = `users/${uid}/payments/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'payments', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudUpsertSalah(uid: string, record: SalahDayRecord): Promise<void> {
  const payload = toSalahRecordDoc(uid, record);
  const path = `users/${uid}/salahRecords/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'salahRecords', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudUpsertGymRecord(
  uid: string,
  date: string,
  completed: boolean
): Promise<void> {
  const id = sanitizeDocId(normalizeDateStr(date), 'gym');
  const path = `users/${uid}/gymRecords/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'gymRecords', id);
    const existing = await getDoc(ref);
    const existingCreatedAt = existing.exists()
      ? (existing.data()?.createdAt as string | undefined)
      : undefined;
    const payload = toGymRecordDoc(uid, date, completed, existingCreatedAt);
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudUpsertWorkoutPlan(uid: string, plan: GymWorkoutPlan): Promise<void> {
  const payload = toWorkoutPlanDoc(uid, plan);
  const path = `users/${uid}/workoutPlans/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'workoutPlans', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudUpsertTask(uid: string, task: TaskItem): Promise<void> {
  const payload = toTaskDoc(uid, task);
  const path = `users/${uid}/tasks/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tasks', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteTask(uid: string, taskId: string): Promise<void> {
  const id = sanitizeDocId(taskId, 't');
  const path = `users/${uid}/tasks/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudUpsertProject(uid: string, project: ProjectItem): Promise<void> {
  const payload = toProjectDoc(uid, project);
  const path = `users/${uid}/projects/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'projects', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteProject(uid: string, projectId: string): Promise<void> {
  const id = sanitizeDocId(projectId, 'pr');
  const path = `users/${uid}/projects/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudUpsertQuickNote(uid: string, note: QuickNote): Promise<void> {
  const payload = toQuickNoteDoc(uid, note);
  const path = `users/${uid}/quickNotes/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'quickNotes', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteQuickNote(uid: string, noteId: string): Promise<void> {
  const id = sanitizeDocId(noteId, 'n');
  const path = `users/${uid}/quickNotes/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'quickNotes', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudUpsertShoppingItem(uid: string, item: ShoppingItem): Promise<void> {
  const payload = toShoppingItemDoc(uid, item);
  const path = `users/${uid}/shoppingList/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'shoppingList', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteShoppingItem(uid: string, itemId: string): Promise<void> {
  const id = sanitizeDocId(itemId, 'b');
  const path = `users/${uid}/shoppingList/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'shoppingList', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudUpsertTransaction(uid: string, tx: TransactionItem): Promise<void> {
  const payload = toTransactionDoc(uid, tx);
  const path = `users/${uid}/transactions/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'transactions', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteTransaction(uid: string, txId: string): Promise<void> {
  const id = sanitizeDocId(txId, 'tx');
  const path = `users/${uid}/transactions/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudUpsertSetting(
  uid: string,
  settingId: 'preferences' | 'notifications' | 'gymConfig' | 'migration' | 'aiState',
  data: Record<string, any>
): Promise<void> {
  const payload = toSettingDoc(uid, settingId, data);
  const path = `users/${uid}/settings/${settingId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'settings', settingId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudClearAllUserData(uid: string): Promise<void> {
  const subcollections = [
    'students',
    'attendance',
    'payments',
    'gymRecords',
    'workoutPlans',
    'tasks',
    'projects',
    'quickNotes',
    'shoppingList',
    'transactions',
    'salahRecords',
    'settings',
  ];

  const refsToDelete: ReturnType<typeof doc>[] = [];
  for (const colName of subcollections) {
    const snap = await getDocs(collection(db, 'users', uid, colName));
    snap.docs.forEach(d => refsToDelete.push(d.ref));
  }

  const CHUNK_SIZE = 350;
  for (let i = 0; i < refsToDelete.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    refsToDelete.slice(i, i + CHUNK_SIZE).forEach(r => batch.delete(r));
    await batch.commit();
  }
}

export async function cloudImportFullBackup(
  uid: string,
  payload: {
    preferences?: UserPreferences;
    students?: Student[];
    attendance?: AttendanceRecord[];
    payments?: TuitionPayment[];
    salah?: Record<string, SalahDayRecord>;
    gymPlans?: GymWorkoutPlan[];
    gymLog?: Record<string, boolean>;
    tasks?: TaskItem[];
    notes?: QuickNote[];
    shopping?: ShoppingItem[];
    projects?: ProjectItem[];
    transactions?: TransactionItem[];
    notifications?: NotificationPreferences;
  }
): Promise<void> {
  const ops: BatchWriteOp[] = [];
  for (const s of payload.students || []) {
    const d = toStudentDoc(uid, s);
    ops.push({ ref: doc(db, 'users', uid, 'students', d.id), data: d });
  }
  for (const a of payload.attendance || []) {
    const d = toAttendanceDoc(uid, a);
    ops.push({ ref: doc(db, 'users', uid, 'attendance', d.id), data: d });
  }
  for (const p of payload.payments || []) {
    const d = toPaymentDoc(uid, p);
    ops.push({ ref: doc(db, 'users', uid, 'payments', d.id), data: d });
  }
  for (const sr of Object.values(payload.salah || {})) {
    if (!sr?.date) continue;
    const d = toSalahRecordDoc(uid, sr);
    ops.push({ ref: doc(db, 'users', uid, 'salahRecords', d.id), data: d });
  }
  for (const plan of payload.gymPlans || []) {
    const d = toWorkoutPlanDoc(uid, plan);
    ops.push({ ref: doc(db, 'users', uid, 'workoutPlans', d.id), data: d });
  }
  for (const [dateKey, completed] of Object.entries(payload.gymLog || {})) {
    const d = toGymRecordDoc(uid, dateKey, completed);
    ops.push({ ref: doc(db, 'users', uid, 'gymRecords', d.id), data: d });
  }
  for (const t of payload.tasks || []) {
    const d = toTaskDoc(uid, t);
    ops.push({ ref: doc(db, 'users', uid, 'tasks', d.id), data: d });
  }
  for (const n of payload.notes || []) {
    const d = toQuickNoteDoc(uid, n);
    ops.push({ ref: doc(db, 'users', uid, 'quickNotes', d.id), data: d });
  }
  for (const item of payload.shopping || []) {
    const d = toShoppingItemDoc(uid, item);
    ops.push({ ref: doc(db, 'users', uid, 'shoppingList', d.id), data: d });
  }
  for (const pr of payload.projects || []) {
    const d = toProjectDoc(uid, pr);
    ops.push({ ref: doc(db, 'users', uid, 'projects', d.id), data: d });
  }
  for (const tx of payload.transactions || []) {
    const d = toTransactionDoc(uid, tx);
    ops.push({ ref: doc(db, 'users', uid, 'transactions', d.id), data: d });
  }
  if (payload.preferences) {
    ops.push({
      ref: doc(db, 'users', uid, 'settings', 'preferences'),
      data: toSettingDoc(uid, 'preferences', payload.preferences),
    });
  }
  if (payload.notifications) {
    ops.push({
      ref: doc(db, 'users', uid, 'settings', 'notifications'),
      data: toSettingDoc(uid, 'notifications', payload.notifications),
    });
  }
  await commitInChunks(ops);
}
