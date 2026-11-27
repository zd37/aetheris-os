import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import {
  User,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail,
} from 'firebase/auth';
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
  AppDataBackup,
  ActiveTab,
  TransactionItem,
  NotificationPreferences,
  CloudSyncStatus,
  MigrationState,
} from '../types';
import {
  DEFAULT_GYM_PLAN,
  DEFAULT_PREFERENCES,
} from '../services/storageService';
import { auth, testConnection } from '../lib/firebase';
import {
  ensureProfileAndMigrateLocalData,
  subscribeToUserCloudData,
  clearLocalUnscopedWorkingStorage,
  cloudUpsertStudent,
  cloudDeleteStudentCascade,
  cloudReplaceAttendanceForDateStudents,
  cloudDeleteAttendance,
  cloudUpsertPayment,
  cloudDeletePayment,
  cloudUpsertSalah,
  cloudUpsertGymRecord,
  cloudUpsertWorkoutPlan,
  cloudUpsertTask,
  cloudDeleteTask,
  cloudUpsertProject,
  cloudDeleteProject,
  cloudUpsertQuickNote,
  cloudDeleteQuickNote,
  cloudUpsertShoppingItem,
  cloudDeleteShoppingItem,
  cloudUpsertTransaction,
  cloudDeleteTransaction,
  cloudUpsertSetting,
  cloudClearAllUserData,
  cloudImportFullBackup,
} from '../services/firestoreSyncService';

const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  morningEnabled: true,
  morningTime: '09:00',
  eveningEnabled: true,
  eveningTime: '20:00',
  soundEnabled: true,
};

interface AppContextType {
  // Authentication & Cloud Sync
  currentUser: User | null;
  authReady: boolean;
  isCloudHydrated: boolean;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  migrationState: MigrationState;
  retryMigration: () => Promise<void>;
  logout: () => Promise<void>;
  sendPasswordResetForCurrentUser: () => Promise<void>;

  // Navigation & Screen
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isProfileModalOpen: boolean;
  setIsProfileModalOpen: (open: boolean) => void;
  isGeminiModalOpen: boolean;
  setIsGeminiModalOpen: (open: boolean) => void;
  geminiInitialPrompt: string;
  setGeminiInitialPrompt: (prompt: string) => void;
  isStorageReady: boolean;
  isGeminiSuggestionDismissed: boolean;
  dismissGeminiSuggestion: (durationHours?: number) => void;

  // Onboarding & Preferences
  preferences: UserPreferences;
  completeOnboarding: (prefs: Partial<UserPreferences>) => void;
  updatePreferences: (prefs: Partial<UserPreferences>) => void;
  resetOnboarding: () => void;

  // Salah
  salahRecords: Record<string, SalahDayRecord>;
  getTodaySalah: () => SalahDayRecord;
  togglePrayer: (prayer: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', dateStr?: string) => void;

  // Tuition & Attendance
  students: Student[];
  attendance: AttendanceRecord[];
  payments: TuitionPayment[];
  addStudent: (student: Omit<Student, 'id' | 'initials' | 'dueAmount' | 'paymentStatus'>) => void;
  updateStudent: (id: string, updates: Partial<Student>) => void;
  deleteStudent: (id: string) => void;
  recordAttendance: (date: string, studentIds: string[], status?: 'completed' | 'missed' | 'rescheduled') => void;
  removeAttendanceForDateStudent: (date: string, studentId: string) => void;
  addPayment: (payment: Omit<TuitionPayment, 'id'>) => void;
  deletePayment: (id: string) => void;
  isCalendarModalOpen: boolean;
  setIsCalendarModalOpen: (open: boolean) => void;
  selectedStudentProfileId: string | null;
  setSelectedStudentProfileId: (id: string | null) => void;

  // Gym
  gymGoal: number;
  setGymGoal: (days: number) => void;
  gymLogs: Record<string, boolean>;
  workoutPlans: GymWorkoutPlan[];
  activeWorkoutPlan: GymWorkoutPlan;
  setActiveWorkoutPlanId: (id: string) => void;
  toggleExercise: (exerciseId: string) => void;
  recordTodayWorkout: () => void;
  toggleGymDayLog: (dateStr: string) => void;

  // Tasks
  tasks: TaskItem[];
  addTask: (task: Omit<TaskItem, 'id'>) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  restoreTask: (task: TaskItem) => void;
  carryForwardTask: (taskId: string) => void;
  editTask: (id: string, updates: Partial<TaskItem>) => void;

  // Transactions (Manual Money Management)
  transactions: TransactionItem[];
  addTransaction: (tx: Omit<TransactionItem, 'id' | 'createdAt'>) => void;
  updateTransaction: (id: string, updates: Partial<TransactionItem>) => void;
  deleteTransaction: (id: string) => void;

  // Notification Preferences
  notificationPreferences: NotificationPreferences;
  updateNotificationPreferences: (prefs: Partial<NotificationPreferences>) => void;

  // Productivity Calendar Modal
  isProductivityCalendarOpen: boolean;
  setIsProductivityCalendarOpen: (open: boolean) => void;
  selectedCalendarDate: string;
  setSelectedCalendarDate: (date: string) => void;

  // Notes & Shopping
  notes: QuickNote[];
  addNote: (content: string, tags?: string[]) => void;
  editNote: (id: string, content: string, tags?: string[]) => void;
  deleteNote: (id: string) => void;

  shoppingList: ShoppingItem[];
  addShoppingItem: (title: string, price: number, note?: string) => void;
  toggleShoppingItem: (id: string) => void;
  deleteShoppingItem: (id: string) => void;

  isNotesModalOpen: boolean;
  setIsNotesModalOpen: (open: boolean) => void;
  isBuyModalOpen: boolean;
  setIsBuyModalOpen: (open: boolean) => void;

  // Projects
  projects: ProjectItem[];
  addProject: (project: Omit<ProjectItem, 'id' | 'progress'>) => void;
  updateProject: (id: string, updates: Partial<ProjectItem>) => void;
  deleteProject: (id: string) => void;
  toggleMilestone: (projectId: string, milestoneId: string) => void;
  addMilestone: (projectId: string, title: string) => void;

  // Copilot Query
  askGemini: (prompt: string) => Promise<{ reply: string; source?: string }>;

  // Backup / Restore
  exportBackup: () => AppDataBackup;
  importBackup: (backup: AppDataBackup) => boolean;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function getLocalDateString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Authentication & Cloud Sync State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isCloudHydrated, setIsCloudHydrated] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [migrationState, setMigrationState] = useState<MigrationState>({ status: 'idle' });
  const activeUnsubscribeRef = useRef<(() => void) | null>(null);
  const sessionEpochRef = useRef<number>(0);

  // Navigation & Modals
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isGeminiModalOpen, setIsGeminiModalOpen] = useState(false);
  const [geminiInitialPrompt, setGeminiInitialPrompt] = useState('');
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [selectedStudentProfileId, setSelectedStudentProfileId] = useState<string | null>(null);
  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
  const [isBuyModalOpen, setIsBuyModalOpen] = useState(false);
  const [isProductivityCalendarOpen, setIsProductivityCalendarOpen] = useState(false);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => getLocalDateString());

  // User-Scoped Data States (Clean empty defaults until cloud hydration finishes)
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [salahRecords, setSalahRecords] = useState<Record<string, SalahDayRecord>>({});
  const [rawStudents, setRawStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<TuitionPayment[]>([]);
  const [gymGoal, setGymGoalState] = useState<number>(4);
  const [gymLogs, setGymLogs] = useState<Record<string, boolean>>({});
  const [workoutPlans, setWorkoutPlans] = useState<GymWorkoutPlan[]>([DEFAULT_GYM_PLAN]);
  const [activeWorkoutPlanId, setActiveWorkoutPlanIdState] = useState<string>(DEFAULT_GYM_PLAN.id);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFS
  );
  const [geminiSuggestionDismissedUntil, setGeminiSuggestionDismissedUntil] = useState<number | null>(null);

  // Clear all in-memory user data when unauthenticated or logging out
  const clearInMemoryUserState = () => {
    setPreferences(DEFAULT_PREFERENCES);
    setSalahRecords({});
    setRawStudents([]);
    setAttendance([]);
    setPayments([]);
    setGymGoalState(4);
    setGymLogs({});
    setWorkoutPlans([DEFAULT_GYM_PLAN]);
    setActiveWorkoutPlanIdState(DEFAULT_GYM_PLAN.id);
    setTasks([]);
    setNotes([]);
    setShoppingList([]);
    setProjects([]);
    setTransactions([]);
    setNotificationPreferences(DEFAULT_NOTIFICATION_PREFS);
    setGeminiSuggestionDismissedUntil(null);
    setActiveTab('home');
    setIsProfileModalOpen(false);
    setIsGeminiModalOpen(false);
    setIsCalendarModalOpen(false);
    setSelectedStudentProfileId(null);
    setIsNotesModalOpen(false);
    setIsBuyModalOpen(false);
    setIsProductivityCalendarOpen(false);
    setIsCloudHydrated(false);
    setSyncError(null);
  };

  // Online / Offline connectivity tracker
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setSyncStatus(prev => (prev === 'offline' ? 'synced' : prev));
    const handleOffline = () => setSyncStatus('offline');
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Test Firestore connection at startup
  useEffect(() => {
    testConnection();
  }, []);

  // Helper to run migration & attach real-time cloud listeners for an authenticated user
  const startCloudSessionForUser = async (user: User, epoch: number) => {
    // Tear down any previous user's listeners first
    if (activeUnsubscribeRef.current) {
      activeUnsubscribeRef.current();
      activeUnsubscribeRef.current = null;
    }

    setIsCloudHydrated(false);
    setSyncError(null);
    setMigrationState({ status: 'checking' });

    const migrationResult = await ensureProfileAndMigrateLocalData(user);

    // Abort if user signed out or changed while migration was running
    if (sessionEpochRef.current !== epoch) {
      return;
    }

    if (!migrationResult.verified) {
      // Do NOT proceed to clear local data or overwrite state if migration failed
      setMigrationState({
        status: 'error',
        error: migrationResult.error || 'Could not verify cloud backup. Local data is safely preserved.',
      });
      return;
    }

    setMigrationState({
      status: 'completed',
      migratedCount: migrationResult.migratedCount,
      lastVerifiedAt: new Date().toISOString(),
    });

    // Attach real-time Firestore listeners ONLY for authenticated UID
    const unsub = subscribeToUserCloudData(user, {
      onStudents: items => setRawStudents(items),
      onAttendance: items => setAttendance(items),
      onPayments: items => setPayments(items),
      onGymLogs: logs => setGymLogs(logs),
      onWorkoutPlans: plans => setWorkoutPlans(plans),
      onTasks: items => setTasks(items),
      onProjects: items => setProjects(items),
      onNotes: items => setNotes(items),
      onShoppingList: items => setShoppingList(items),
      onTransactions: items => setTransactions(items),
      onSalahRecords: records => setSalahRecords(records),
      onPreferences: prefs => setPreferences(prefs),
      onNotificationPreferences: notif => setNotificationPreferences(notif),
      onGymConfig: cfg => {
        setGymGoalState(cfg.gymGoal);
        setActiveWorkoutPlanIdState(cfg.activeWorkoutPlanId);
      },
      onAiState: dismissedUntil => setGeminiSuggestionDismissedUntil(dismissedUntil),
      onInitialHydrationComplete: () => {
        if (sessionEpochRef.current === epoch) {
          setIsCloudHydrated(true);
        }
      },
      onSyncStatusChange: status => setSyncStatus(status),
      onSyncError: msg => setSyncError(msg),
    });

    if (sessionEpochRef.current !== epoch) {
      unsub();
      return;
    }
    activeUnsubscribeRef.current = unsub;
  };

  // Auth State Observer
  useEffect(() => {
    let active = true;
    const unsubAuth = onAuthStateChanged(auth, async user => {
      if (!active) return;

      const epoch = ++sessionEpochRef.current;

      if (activeUnsubscribeRef.current) {
        activeUnsubscribeRef.current();
        activeUnsubscribeRef.current = null;
      }

      if (!user) {
        setCurrentUser(null);
        clearInMemoryUserState();
        setMigrationState({ status: 'idle' });
        setAuthReady(true);
        return;
      }

      clearInMemoryUserState();
      setCurrentUser(user);
      setAuthReady(true);
      await startCloudSessionForUser(user, epoch);
    });

    return () => {
      active = false;
      sessionEpochRef.current += 1;
      unsubAuth();
      if (activeUnsubscribeRef.current) {
        activeUnsubscribeRef.current();
        activeUnsubscribeRef.current = null;
      }
    };
  }, []);

  const retryMigration = async () => {
    if (!currentUser) return;
    const epoch = ++sessionEpochRef.current;
    await startCloudSessionForUser(currentUser, epoch);
  };

  const logout = async () => {
    sessionEpochRef.current += 1;
    if (activeUnsubscribeRef.current) {
      activeUnsubscribeRef.current();
      activeUnsubscribeRef.current = null;
    }
    clearInMemoryUserState();
    clearLocalUnscopedWorkingStorage();
    await signOut(auth);
  };

  const sendPasswordResetForCurrentUser = async () => {
    if (!currentUser?.email) {
      throw new Error('No email address associated with this account.');
    }
    await sendPasswordResetEmail(auth, currentUser.email);
  };

  // Derived Students with live payment & attendance stats (prevents feedback write loops)
  const students = useMemo<Student[]>(() => {
    const now = new Date();
    const currentMonthStr = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const yearMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    return rawStudents.map(student => {
      const studentPayments = payments.filter(
        p => p.studentId === student.id && (p.month === currentMonthStr || p.paymentDate.startsWith(yearMonthPrefix))
      );
      const totalPaid = studentPayments.reduce((acc, p) => acc + p.amount, 0);
      const dueAmount = Math.max(0, student.monthlyFee - totalPaid);

      let paymentStatus: 'Paid' | 'Pending' | 'Partial' = 'Pending';
      if (dueAmount === 0 && totalPaid > 0) {
        paymentStatus = 'Paid';
      } else if (totalPaid > 0 && dueAmount > 0) {
        paymentStatus = 'Partial';
      }

      const studentAttendance = attendance.filter(a => a.studentId === student.id);
      const completedSessions = studentAttendance.filter(a => a.status === 'completed').length;
      const rescheduledCount = studentAttendance.filter(a => a.status === 'rescheduled').length;
      const missedCount = studentAttendance.filter(a => a.status === 'missed').length;
      const totalHeld = completedSessions + missedCount;
      const attendanceRate = totalHeld > 0 ? Math.round((completedSessions / totalHeld) * 100) : 100;

      return {
        ...student,
        dueAmount,
        paymentStatus,
        rescheduledCount,
        attendanceRate,
      };
    });
  }, [rawStudents, payments, attendance]);

  // Gemini Suggestion Dismissal
  const isGeminiSuggestionDismissed = Boolean(
    geminiSuggestionDismissedUntil && Date.now() < geminiSuggestionDismissedUntil
  );

  const dismissGeminiSuggestion = (durationHours: number = 4) => {
    const now = new Date();
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
    const hoursFromNow = Date.now() + durationHours * 60 * 60 * 1000;
    const until = Math.max(hoursFromNow, endOfDay);

    setGeminiSuggestionDismissedUntil(until);
    if (currentUser) {
      cloudUpsertSetting(currentUser.uid, 'aiState', { geminiSuggestionDismissedUntil: until }).catch(
        err => console.error(err)
      );
    }
  };

  // Salah methods
  const getTodaySalah = (): SalahDayRecord => {
    const today = getLocalDateString();
    if (salahRecords[today]) {
      return salahRecords[today];
    }
    return {
      date: today,
      fajr: false,
      dhuhr: false,
      asr: false,
      maghrib: false,
      isha: false,
    };
  };

  const togglePrayer = (prayer: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', dateStr?: string) => {
    const targetDate = dateStr || getLocalDateString();
    const now = new Date().toISOString();
    const current = salahRecords[targetDate] || {
      date: targetDate,
      fajr: false,
      dhuhr: false,
      asr: false,
      maghrib: false,
      isha: false,
      createdAt: now,
    };
    const updated: SalahDayRecord = {
      ...current,
      [prayer]: !current[prayer],
      createdAt: current.createdAt || now,
      updatedAt: now,
    };
    setSalahRecords(prev => ({ ...prev, [targetDate]: updated }));
    if (currentUser) {
      cloudUpsertSalah(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  // Tuition methods
  const addStudent = (studentData: Omit<Student, 'id' | 'initials' | 'dueAmount' | 'paymentStatus'>) => {
    const initials =
      studentData.name
        .split(' ')
        .map(part => part[0])
        .filter(Boolean)
        .join('')
        .substring(0, 2)
        .toUpperCase() || 'ST';
    const now = new Date().toISOString();

    const newStudent: Student = {
      ...studentData,
      id: `s-${Date.now()}`,
      initials,
      dueAmount: studentData.monthlyFee,
      paymentStatus: 'Pending',
      attendanceRate: 100,
      rescheduledCount: 0,
      monthlyTarget: studentData.monthlyTarget || 16,
      createdAt: now,
      updatedAt: now,
    };
    setRawStudents(prev => [...prev, newStudent]);
    if (currentUser) {
      cloudUpsertStudent(currentUser.uid, newStudent).catch(err => console.error(err));
    }
  };

  const updateStudent = (id: string, updates: Partial<Student>) => {
    const existing = rawStudents.find(s => s.id === id);
    if (!existing) return;
    const now = new Date().toISOString();
    const updated: Student = {
      ...existing,
      ...updates,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    if (updates.name) {
      updated.initials =
        updates.name
          .split(' ')
          .map(part => part[0])
          .filter(Boolean)
          .join('')
          .substring(0, 2)
          .toUpperCase() || existing.initials;
    }
    setRawStudents(prev => prev.map(s => (s.id === id ? updated : s)));
    if (currentUser) {
      cloudUpsertStudent(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  const deleteStudent = (id: string) => {
    const attIds = attendance.filter(a => a.studentId === id).map(a => a.id);
    const payIds = payments.filter(p => p.studentId === id).map(p => p.id);

    setRawStudents(prev => prev.filter(s => s.id !== id));
    setAttendance(prev => prev.filter(a => a.studentId !== id));
    setPayments(prev => prev.filter(p => p.studentId !== id));

    if (currentUser) {
      cloudDeleteStudentCascade(currentUser.uid, id, attIds, payIds).catch(err => console.error(err));
    }
  };

  const recordAttendance = (
    date: string,
    studentIds: string[],
    status: 'completed' | 'missed' | 'rescheduled' = 'completed'
  ) => {
    const now = new Date().toISOString();
    const removeIds = attendance
      .filter(a => a.date === date && studentIds.includes(a.studentId))
      .map(a => a.id);
    const newRecords: AttendanceRecord[] = studentIds.map((studentId, idx) => ({
      id: `att-${Date.now()}-${idx}-${studentId}`,
      date,
      studentId,
      status,
      topic: 'Regular lesson',
      createdAt: now,
      updatedAt: now,
    }));

    setAttendance(prev => [
      ...prev.filter(a => !(a.date === date && studentIds.includes(a.studentId))),
      ...newRecords,
    ]);

    if (currentUser) {
      cloudReplaceAttendanceForDateStudents(currentUser.uid, removeIds, newRecords).catch(err =>
        console.error(err)
      );
    }
  };

  const removeAttendanceForDateStudent = (date: string, studentId: string) => {
    const toRemove = attendance.filter(a => a.date === date && a.studentId === studentId);
    setAttendance(prev => prev.filter(a => !(a.date === date && a.studentId === studentId)));
    if (currentUser) {
      toRemove.forEach(rec => {
        cloudDeleteAttendance(currentUser.uid, rec.id).catch(err => console.error(err));
      });
    }
  };

  const addPayment = (paymentData: Omit<TuitionPayment, 'id'>) => {
    const now = new Date().toISOString();
    const newPayment: TuitionPayment = {
      ...paymentData,
      id: `p-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
    };
    setPayments(prev => [newPayment, ...prev]);
    if (currentUser) {
      cloudUpsertPayment(currentUser.uid, newPayment).catch(err => console.error(err));
    }
  };

  const deletePayment = (id: string) => {
    setPayments(prev => prev.filter(p => p.id !== id));
    if (currentUser) {
      cloudDeletePayment(currentUser.uid, id).catch(err => console.error(err));
    }
  };

  // Gym methods
  const activeWorkoutPlan =
    workoutPlans.find(p => p.id === activeWorkoutPlanId) || workoutPlans[0] || DEFAULT_GYM_PLAN;

  const setGymGoal = (days: number) => {
    setGymGoalState(days);
    if (currentUser) {
      cloudUpsertSetting(currentUser.uid, 'gymConfig', {
        gymGoal: days,
        activeWorkoutPlanId,
      }).catch(err => console.error(err));
    }
  };

  const setActiveWorkoutPlanId = (id: string) => {
    setActiveWorkoutPlanIdState(id);
    if (currentUser) {
      cloudUpsertSetting(currentUser.uid, 'gymConfig', {
        gymGoal,
        activeWorkoutPlanId: id,
      }).catch(err => console.error(err));
    }
  };

  const toggleExercise = (exerciseId: string) => {
    const now = new Date().toISOString();
    const targetPlan = workoutPlans.find(p => p.id === activeWorkoutPlan.id) || activeWorkoutPlan;
    const updatedPlan: GymWorkoutPlan = {
      ...targetPlan,
      exercises: targetPlan.exercises.map(ex =>
        ex.id === exerciseId ? { ...ex, completed: !ex.completed } : ex
      ),
      createdAt: targetPlan.createdAt || now,
      updatedAt: now,
    };
    setWorkoutPlans(prev => {
      const exists = prev.some(p => p.id === updatedPlan.id);
      return exists ? prev.map(p => (p.id === updatedPlan.id ? updatedPlan : p)) : [updatedPlan, ...prev];
    });
    if (currentUser) {
      cloudUpsertWorkoutPlan(currentUser.uid, updatedPlan).catch(err => console.error(err));
    }
  };

  const recordTodayWorkout = () => {
    const today = getLocalDateString();
    const nextVal = !gymLogs[today];
    setGymLogs(prev => ({ ...prev, [today]: nextVal }));
    if (currentUser) {
      cloudUpsertGymRecord(currentUser.uid, today, nextVal).catch(err => console.error(err));
    }
  };

  const toggleGymDayLog = (dateStr: string) => {
    const nextVal = !gymLogs[dateStr];
    setGymLogs(prev => ({ ...prev, [dateStr]: nextVal }));
    if (currentUser) {
      cloudUpsertGymRecord(currentUser.uid, dateStr, nextVal).catch(err => console.error(err));
    }
  };

  // Task methods
  const addTask = (taskData: Omit<TaskItem, 'id'>) => {
    const now = new Date().toISOString();
    const newTask: TaskItem = {
      ...taskData,
      id: `t-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    };
    setTasks(prev => [newTask, ...prev]);
    if (currentUser) {
      cloudUpsertTask(currentUser.uid, newTask).catch(err => console.error(err));
    }
  };

  const toggleTask = (id: string) => {
    const existing = tasks.find(t => t.id === id);
    if (!existing) return;
    const now = new Date().toISOString();
    const completed = !existing.completed;
    const updated: TaskItem = {
      ...existing,
      completed,
      completedAt: completed
        ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : undefined,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    setTasks(prev => prev.map(t => (t.id === id ? updated : t)));
    if (currentUser) {
      cloudUpsertTask(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  const deleteTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
    if (currentUser) {
      cloudDeleteTask(currentUser.uid, id).catch(err => console.error(err));
    }
  };

  const restoreTask = (task: TaskItem) => {
    const now = new Date().toISOString();
    const withTimestamps: TaskItem = {
      ...task,
      createdAt: task.createdAt || now,
      updatedAt: now,
    };
    setTasks(prev => {
      if (prev.some(t => t.id === task.id)) return prev;
      return [withTimestamps, ...prev];
    });
    if (currentUser) {
      cloudUpsertTask(currentUser.uid, withTimestamps).catch(err => console.error(err));
    }
  };

  const carryForwardTask = (taskId: string) => {
    const original = tasks.find(t => t.id === taskId);
    if (!original) return;
    const now = new Date().toISOString();
    const todayStr = getLocalDateString();
    const carriedTask: TaskItem = {
      ...original,
      id: `t-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      dueDate: todayStr,
      period: 'daily',
      completed: false,
      completedAt: undefined,
      carriedFromId: original.id,
      createdAt: now,
      updatedAt: now,
    };
    setTasks(prev => [carriedTask, ...prev]);
    if (currentUser) {
      cloudUpsertTask(currentUser.uid, carriedTask).catch(err => console.error(err));
    }
  };

  const editTask = (id: string, updates: Partial<TaskItem>) => {
    const existing = tasks.find(t => t.id === id);
    if (!existing) return;
    const now = new Date().toISOString();
    const updated: TaskItem = {
      ...existing,
      ...updates,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    setTasks(prev => prev.map(t => (t.id === id ? updated : t)));
    if (currentUser) {
      cloudUpsertTask(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  // Transaction methods
  const addTransaction = (txData: Omit<TransactionItem, 'id' | 'createdAt'>) => {
    const now = new Date().toISOString();
    const newTx: TransactionItem = {
      ...txData,
      id: `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    };
    setTransactions(prev => [newTx, ...prev]);
    if (currentUser) {
      cloudUpsertTransaction(currentUser.uid, newTx).catch(err => console.error(err));
    }
  };

  const updateTransaction = (id: string, updates: Partial<TransactionItem>) => {
    const existing = transactions.find(tx => tx.id === id);
    if (!existing) return;
    const now = new Date().toISOString();
    const updated: TransactionItem = {
      ...existing,
      ...updates,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    setTransactions(prev => prev.map(tx => (tx.id === id ? updated : tx)));
    if (currentUser) {
      cloudUpsertTransaction(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  const deleteTransaction = (id: string) => {
    setTransactions(prev => prev.filter(tx => tx.id !== id));
    if (currentUser) {
      cloudDeleteTransaction(currentUser.uid, id).catch(err => console.error(err));
    }
  };

  // Notification Preferences
  const updateNotificationPreferences = (prefs: Partial<NotificationPreferences>) => {
    const updated = { ...notificationPreferences, ...prefs };
    setNotificationPreferences(updated);
    if (currentUser) {
      cloudUpsertSetting(currentUser.uid, 'notifications', updated).catch(err => console.error(err));
    }
  };

  // Notes methods
  const addNote = (content: string, tags: string[] = ['#Note']) => {
    const now = new Date().toISOString();
    const newNote: QuickNote = {
      id: `n-${Date.now()}`,
      content,
      tags,
      createdAt: now,
      updatedAt: now,
    };
    setNotes(prev => [newNote, ...prev]);
    if (currentUser) {
      cloudUpsertQuickNote(currentUser.uid, newNote).catch(err => console.error(err));
    }
  };

  const editNote = (id: string, content: string, tags?: string[]) => {
    const existing = notes.find(n => n.id === id);
    if (!existing) return;
    const updated: QuickNote = {
      ...existing,
      content,
      tags: tags || existing.tags,
      updatedAt: new Date().toISOString(),
    };
    setNotes(prev => prev.map(n => (n.id === id ? updated : n)));
    if (currentUser) {
      cloudUpsertQuickNote(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  const deleteNote = (id: string) => {
    setNotes(prev => prev.filter(n => n.id !== id));
    if (currentUser) {
      cloudDeleteQuickNote(currentUser.uid, id).catch(err => console.error(err));
    }
  };

  // Shopping methods
  const addShoppingItem = (title: string, price: number, note: string = '') => {
    const now = new Date().toISOString();
    const newItem: ShoppingItem = {
      id: `b-${Date.now()}`,
      title,
      price,
      note,
      completed: false,
      createdAt: now,
      updatedAt: now,
    };
    setShoppingList(prev => [newItem, ...prev]);
    if (currentUser) {
      cloudUpsertShoppingItem(currentUser.uid, newItem).catch(err => console.error(err));
    }
  };

  const toggleShoppingItem = (id: string) => {
    const existing = shoppingList.find(item => item.id === id);
    if (!existing) return;
    const now = new Date().toISOString();
    const updated: ShoppingItem = {
      ...existing,
      completed: !existing.completed,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    setShoppingList(prev => prev.map(item => (item.id === id ? updated : item)));
    if (currentUser) {
      cloudUpsertShoppingItem(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  const deleteShoppingItem = (id: string) => {
    setShoppingList(prev => prev.filter(item => item.id !== id));
    if (currentUser) {
      cloudDeleteShoppingItem(currentUser.uid, id).catch(err => console.error(err));
    }
  };

  // Projects methods
  const addProject = (projectData: Omit<ProjectItem, 'id' | 'progress'>) => {
    const now = new Date().toISOString();
    const newProject: ProjectItem = {
      ...projectData,
      id: `pr-${Date.now()}`,
      progress: 0,
      createdAt: now,
      updatedAt: now,
    };
    setProjects(prev => [newProject, ...prev]);
    if (currentUser) {
      cloudUpsertProject(currentUser.uid, newProject).catch(err => console.error(err));
    }
  };

  const updateProject = (id: string, updates: Partial<ProjectItem>) => {
    const existing = projects.find(p => p.id === id);
    if (!existing) return;
    const now = new Date().toISOString();
    const updated: ProjectItem = {
      ...existing,
      ...updates,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    if (updated.milestones && updated.milestones.length > 0) {
      const completedCount = updated.milestones.filter(m => m.completed).length;
      updated.progress = Math.round((completedCount / updated.milestones.length) * 100);
    }
    setProjects(prev => prev.map(p => (p.id === id ? updated : p)));
    if (currentUser) {
      cloudUpsertProject(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  const deleteProject = (id: string) => {
    setProjects(prev => prev.filter(p => p.id !== id));
    if (currentUser) {
      cloudDeleteProject(currentUser.uid, id).catch(err => console.error(err));
    }
  };

  const toggleMilestone = (projectId: string, milestoneId: string) => {
    const existing = projects.find(p => p.id === projectId);
    if (!existing) return;
    const now = new Date().toISOString();
    const milestones = existing.milestones.map(m =>
      m.id === milestoneId ? { ...m, completed: !m.completed } : m
    );
    const completedCount = milestones.filter(m => m.completed).length;
    const progress = milestones.length > 0 ? Math.round((completedCount / milestones.length) * 100) : 0;
    const updated: ProjectItem = {
      ...existing,
      milestones,
      progress,
      status:
        progress === 100
          ? 'Completed'
          : existing.status === 'Completed'
          ? 'In Progress'
          : existing.status,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    setProjects(prev => prev.map(p => (p.id === projectId ? updated : p)));
    if (currentUser) {
      cloudUpsertProject(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  const addMilestone = (projectId: string, title: string) => {
    const existing = projects.find(p => p.id === projectId);
    if (!existing) return;
    const now = new Date().toISOString();
    const milestones = [...existing.milestones, { id: `m-${Date.now()}`, title, completed: false }];
    const completedCount = milestones.filter(m => m.completed).length;
    const progress = Math.round((completedCount / milestones.length) * 100);
    const updated: ProjectItem = {
      ...existing,
      milestones,
      progress,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    setProjects(prev => prev.map(p => (p.id === projectId ? updated : p)));
    if (currentUser) {
      cloudUpsertProject(currentUser.uid, updated).catch(err => console.error(err));
    }
  };

  // Preferences & Onboarding
  const completeOnboarding = (prefs: Partial<UserPreferences>) => {
    const updated: UserPreferences = {
      ...preferences,
      ...prefs,
      onboardingCompleted: true,
    };
    setPreferences(updated);
    if (prefs.weeklyGymTarget) {
      setGymGoalState(prefs.weeklyGymTarget);
    }
    if (currentUser) {
      cloudUpsertSetting(currentUser.uid, 'preferences', updated).catch(err => console.error(err));
      if (prefs.weeklyGymTarget) {
        cloudUpsertSetting(currentUser.uid, 'gymConfig', {
          gymGoal: prefs.weeklyGymTarget,
          activeWorkoutPlanId,
        }).catch(err => console.error(err));
      }
    }
  };

  const updatePreferences = (prefs: Partial<UserPreferences>) => {
    const updated: UserPreferences = { ...preferences, ...prefs };
    setPreferences(updated);
    if (prefs.weeklyGymTarget !== undefined) {
      setGymGoalState(prefs.weeklyGymTarget);
    }
    if (currentUser) {
      cloudUpsertSetting(currentUser.uid, 'preferences', updated).catch(err => console.error(err));
      if (prefs.weeklyGymTarget !== undefined) {
        cloudUpsertSetting(currentUser.uid, 'gymConfig', {
          gymGoal: prefs.weeklyGymTarget,
          activeWorkoutPlanId,
        }).catch(err => console.error(err));
      }
    }
  };

  const resetOnboarding = () => {
    const updated: UserPreferences = { ...preferences, onboardingCompleted: false };
    setPreferences(updated);
    if (currentUser) {
      cloudUpsertSetting(currentUser.uid, 'preferences', updated).catch(err => console.error(err));
    }
  };

  // Gemini Copilot integration strictly scoped to authenticated user's cloud records
  const askGemini = async (prompt: string): Promise<{ reply: string; source?: string }> => {
    if (!currentUser) {
      return {
        reply: 'Please sign in to your Aetheris OS account so Gemini can advise using your personal cloud records.',
        source: 'auth-guard',
      };
    }

    const context = {
      user: preferences.name || currentUser.displayName || 'Explorer',
      uid: currentUser.uid,
      tasks: tasks.map(t => ({
        title: t.title,
        completed: t.completed,
        priority: t.priority,
        category: t.category,
        dueTime: t.dueTime,
      })),
      students: students.map(s => ({
        name: s.name,
        grade: s.gradeOrClass,
        monthlyFee: s.monthlyFee,
        dueAmount: s.dueAmount,
        paymentStatus: s.paymentStatus,
        attendanceRate: s.attendanceRate,
        nextSession: s.nextSessionTime,
      })),
      gym: {
        weeklyGoal: gymGoal,
        completedDaysCount: Object.values(gymLogs).filter(Boolean).length,
      },
      projects: projects.map(p => ({
        title: p.title,
        status: p.status,
        progress: p.progress,
        nextVector: p.nextVector,
      })),
    };

    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/gemini/assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ prompt, context }),
      });
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      const data = await res.json();
      return { reply: data.reply || 'No response generated.', source: data.source };
    } catch (err: any) {
      console.warn('Gemini request failed, relying on frontend copilot logic:', err);
      return {
        reply: `System Status: You have ${tasks.filter(t => !t.completed).length} pending tasks today. Next session is with ${students[0]?.name || 'a student'}. Stay focused and keep momentum!`,
        source: 'client-resilience',
      };
    }
  };

  // Backup & Restore (Cloud-synced + JSON portability)
  const exportBackup = (): AppDataBackup => {
    return {
      version: 2,
      timestamp: new Date().toISOString(),
      preferences,
      students,
      attendance,
      payments,
      salah: salahRecords,
      gymPlans: workoutPlans,
      gymLog: gymLogs,
      tasks,
      notes,
      shopping: shoppingList,
      projects,
      transactions,
      notifications: notificationPreferences,
    };
  };

  const importBackup = (backup: AppDataBackup): boolean => {
    try {
      if (!backup) return false;

      // Preserve existing createdAt timestamps for any matching document IDs
      const studentCreatedMap = new Map(rawStudents.map(s => [s.id, s.createdAt]));
      const attCreatedMap = new Map(attendance.map(a => [a.id, a.createdAt]));
      const payCreatedMap = new Map(payments.map(p => [p.id, p.createdAt]));
      const taskCreatedMap = new Map(tasks.map(t => [t.id, t.createdAt]));
      const projCreatedMap = new Map(projects.map(p => [p.id, p.createdAt]));
      const txCreatedMap = new Map(transactions.map(tx => [tx.id, tx.createdAt]));

      const normalizedStudents = backup.students?.map(s => ({
        ...s,
        createdAt: s.createdAt || studentCreatedMap.get(s.id),
      }));
      const normalizedAtt = backup.attendance?.map(a => ({
        ...a,
        createdAt: a.createdAt || attCreatedMap.get(a.id),
      }));
      const normalizedPay = backup.payments?.map(p => ({
        ...p,
        createdAt: p.createdAt || payCreatedMap.get(p.id),
      }));
      const normalizedTasks = backup.tasks?.map(t => ({
        ...t,
        createdAt: t.createdAt || taskCreatedMap.get(t.id),
      }));
      const normalizedProjects = backup.projects?.map(p => ({
        ...p,
        createdAt: p.createdAt || projCreatedMap.get(p.id),
      }));
      const normalizedTx = backup.transactions?.map(tx => ({
        ...tx,
        createdAt: tx.createdAt || txCreatedMap.get(tx.id) || new Date().toISOString(),
      }));

      if (backup.preferences) setPreferences(backup.preferences);
      if (normalizedStudents) setRawStudents(normalizedStudents);
      if (normalizedAtt) setAttendance(normalizedAtt);
      if (normalizedPay) setPayments(normalizedPay);
      if (backup.salah) setSalahRecords(backup.salah);
      if (backup.gymPlans) setWorkoutPlans(backup.gymPlans);
      if (backup.gymLog) setGymLogs(backup.gymLog);
      if (normalizedTasks) setTasks(normalizedTasks);
      if (backup.notes) setNotes(backup.notes);
      if (backup.shopping) setShoppingList(backup.shopping);
      if (normalizedProjects) setProjects(normalizedProjects);
      if (normalizedTx) setTransactions(normalizedTx);
      if (backup.notifications) setNotificationPreferences(backup.notifications);

      if (currentUser) {
        cloudImportFullBackup(currentUser.uid, {
          preferences: backup.preferences,
          students: normalizedStudents,
          attendance: normalizedAtt,
          payments: normalizedPay,
          salah: backup.salah,
          gymPlans: backup.gymPlans,
          gymLog: backup.gymLog,
          tasks: normalizedTasks,
          notes: backup.notes,
          shopping: backup.shopping,
          projects: normalizedProjects,
          transactions: normalizedTx,
          notifications: backup.notifications,
        }).catch(err => console.error('[Aetheris Import] Cloud upload error:', err));
      }

      return true;
    } catch {
      return false;
    }
  };

  const resetAllData = () => {
    const emptyPrefs = { ...DEFAULT_PREFERENCES, onboardingCompleted: false };
    setPreferences(emptyPrefs);
    setRawStudents([]);
    setAttendance([]);
    setPayments([]);
    setTasks([]);
    setNotes([]);
    setShoppingList([]);
    setProjects([]);
    setTransactions([]);
    setSalahRecords({});
    setGymGoalState(4);
    setGymLogs({});
    setWorkoutPlans([DEFAULT_GYM_PLAN]);
    setActiveWorkoutPlanIdState(DEFAULT_GYM_PLAN.id);

    clearLocalUnscopedWorkingStorage();
    if (currentUser) {
      cloudClearAllUserData(currentUser.uid)
        .then(() => cloudUpsertSetting(currentUser.uid, 'preferences', emptyPrefs))
        .catch(err => console.error('[Aetheris Reset] Cloud reset failed:', err));
    }
  };

  const isStorageReady = authReady && (!currentUser || isCloudHydrated);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        authReady,
        isCloudHydrated,
        syncStatus,
        syncError,
        migrationState,
        retryMigration,
        logout,
        sendPasswordResetForCurrentUser,

        activeTab,
        setActiveTab,
        isProfileModalOpen,
        setIsProfileModalOpen,
        isGeminiModalOpen,
        setIsGeminiModalOpen,
        geminiInitialPrompt,
        setGeminiInitialPrompt,
        isStorageReady,
        isGeminiSuggestionDismissed,
        dismissGeminiSuggestion,

        preferences,
        completeOnboarding,
        updatePreferences,
        resetOnboarding,

        salahRecords,
        getTodaySalah,
        togglePrayer,

        students,
        attendance,
        payments,
        addStudent,
        updateStudent,
        deleteStudent,
        recordAttendance,
        removeAttendanceForDateStudent,
        addPayment,
        deletePayment,
        isCalendarModalOpen,
        setIsCalendarModalOpen,
        selectedStudentProfileId,
        setSelectedStudentProfileId,

        gymGoal,
        setGymGoal,
        gymLogs,
        workoutPlans,
        activeWorkoutPlan,
        setActiveWorkoutPlanId,
        toggleExercise,
        recordTodayWorkout,
        toggleGymDayLog,

        tasks,
        addTask,
        toggleTask,
        deleteTask,
        restoreTask,
        carryForwardTask,
        editTask,
        transactions,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        notificationPreferences,
        updateNotificationPreferences,
        isProductivityCalendarOpen,
        setIsProductivityCalendarOpen,
        selectedCalendarDate,
        setSelectedCalendarDate,

        notes,
        addNote,
        editNote,
        deleteNote,

        shoppingList,
        addShoppingItem,
        toggleShoppingItem,
        deleteShoppingItem,

        isNotesModalOpen,
        setIsNotesModalOpen,
        isBuyModalOpen,
        setIsBuyModalOpen,

        projects,
        addProject,
        updateProject,
        deleteProject,
        toggleMilestone,
        addMilestone,

        askGemini,
        exportBackup,
        importBackup,
        resetAllData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
