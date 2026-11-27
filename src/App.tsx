import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { IOSStatusBar } from './components/layout/IOSStatusBar';
import { BottomNavigation } from './components/layout/BottomNavigation';
import { HomeScreen } from './components/home/HomeScreen';
import { TuitionScreen } from './components/tuition/TuitionScreen';
import { GymScreen } from './components/gym/GymScreen';
import { TodoScreen } from './components/todo/TodoScreen';
import { ProjectsScreen } from './components/projects/ProjectsScreen';
import { MoneyManagementScreen } from './components/money/MoneyManagementScreen';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { AuthScreen } from './components/auth/AuthScreen';
import { GeminiModal } from './components/gemini/GeminiModal';
import { ProfileSettingsModal } from './components/profile/ProfileSettingsModal';
import { CyberLogo } from './components/common/CyberLogo';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AnimatePresence, motion } from 'motion/react';
import {
  displaySystemNotification,
  getMotivationalMessage,
  getNotificationPermissionStatus,
} from './services/notificationService';

const CyberLoadingScreen: React.FC<{ label: string }> = ({ label }) => (
  <div className="fixed inset-0 bg-[#070b12] flex flex-col items-center justify-center text-[#edf5ff] z-50">
    <div className="w-16 h-16 rounded-2xl bg-[#0c1320] border border-[#35d9ff]/30 flex items-center justify-center text-[#35d9ff] shadow-[0_0_24px_rgba(53,217,255,0.2)] mb-4">
      <CyberLogo size="md" />
    </div>
    <div className="flex items-center space-x-2">
      <span className="w-1.5 h-1.5 rounded-full bg-[#35d9ff] animate-ping" />
      <span className="font-mono text-xs tracking-widest uppercase text-[#91a2b8]">
        {label}
      </span>
    </div>
  </div>
);

const MainAppContent: React.FC = () => {
  const {
    currentUser,
    authReady,
    isCloudHydrated,
    migrationState,
    retryMigration,
    logout,
    activeTab,
    preferences,
    notificationPreferences,
  } = useApp();

  // Register Service Worker and Daily Notification Scheduler
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser) return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .catch(err => {
          console.warn('[Aetheris PWA] Service Worker registration failed:', err);
        });
    }

    const checkSchedule = () => {
      if (!notificationPreferences?.enabled) return;
      if (getNotificationPermissionStatus() !== 'granted') return;

      const now = new Date();
      const currentHours = String(now.getHours()).padStart(2, '0');
      const currentMinutes = String(now.getMinutes()).padStart(2, '0');
      const currentTimeStr = `${currentHours}:${currentMinutes}`;
      const todayDateStr = now.toISOString().split('T')[0];

      if (
        notificationPreferences.morningEnabled &&
        currentTimeStr === notificationPreferences.morningTime
      ) {
        const lastSentMorning = localStorage.getItem('aetheris_last_morning_notification');
        if (lastSentMorning !== todayDateStr) {
          const msg = getMotivationalMessage('morning');
          displaySystemNotification('Aetheris OS • Morning Kickstart ⚡', msg);
          localStorage.setItem('aetheris_last_morning_notification', todayDateStr);
        }
      }

      if (
        notificationPreferences.eveningEnabled &&
        currentTimeStr === notificationPreferences.eveningTime
      ) {
        const lastSentEvening = localStorage.getItem('aetheris_last_evening_notification');
        if (lastSentEvening !== todayDateStr) {
          const msg = getMotivationalMessage('evening');
          displaySystemNotification('Aetheris OS • Evening Debrief 🌙', msg);
          localStorage.setItem('aetheris_last_evening_notification', todayDateStr);
        }
      }
    };

    checkSchedule();
    const interval = setInterval(checkSchedule, 45000);
    return () => clearInterval(interval);
  }, [notificationPreferences, currentUser]);

  // 1. Wait for Firebase Auth initialization
  if (!authReady) {
    return <CyberLoadingScreen label="Initializing Secure Session..." />;
  }

  // 2. Unauthenticated users see the cyber Login / Registration screen
  if (!currentUser) {
    return <AuthScreen />;
  }

  // 3. Local-to-Cloud Migration Error / Retry Guard (preserves local data until verified)
  if (migrationState.status === 'error') {
    return (
      <div className="min-h-screen bg-[#070b12] text-[#edf5ff] flex items-center justify-center p-5">
        <div className="w-full max-w-md bg-[#0c1320] border border-[#fb923c]/40 rounded-3xl p-6 space-y-4 shadow-2xl">
          <div className="flex items-center space-x-3">
            <div className="w-11 h-11 rounded-2xl bg-[#fb923c]/15 border border-[#fb923c]/40 flex items-center justify-center text-[#fb923c]">
              <span className="material-symbols-outlined text-[24px]">cloud_sync</span>
            </div>
            <div>
              <h2 className="text-base font-bold text-[#edf5ff]">Cloud Migration Paused</h2>
              <p className="font-mono text-[11px] text-[#91a2b8]">
                Local device records are intact &amp; protected
              </p>
            </div>
          </div>

          <p className="text-xs text-[#91a2b8] leading-relaxed">
            We could not verify uploading your existing local records to your cloud account. Nothing has been deleted. Please check your connection and retry.
          </p>

          {migrationState.error && (
            <div className="bg-[#090f19] border border-[#202c3d]/60 rounded-xl p-3 text-[11px] font-mono text-[#ffb4c1] break-words">
              {migrationState.error}
            </div>
          )}

          <div className="flex space-x-2.5 pt-1">
            <button
              type="button"
              onClick={() => logout()}
              className="flex-1 py-2.5 rounded-xl bg-[#162338] text-[#91a2b8] hover:text-[#edf5ff] font-mono text-xs font-semibold transition-colors"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={() => retryMigration()}
              className="flex-1 py-2.5 rounded-xl bg-[#35d9ff] text-[#003641] font-mono text-xs font-bold hover:bg-[#b5edff] transition-all active:scale-95"
            >
              Retry Migration
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Wait for initial Cloud Firestore hydration & migration check before rendering dashboard or onboarding
  if (!isCloudHydrated) {
    return (
      <CyberLoadingScreen
        label={
          migrationState.status === 'checking'
            ? 'Checking & Syncing Cloud Vault...'
            : 'Hydrating Personal Cloud Data...'
        }
      />
    );
  }

  // 5. Onboarding for brand new accounts with no completed setup
  if (!preferences.onboardingCompleted) {
    return <OnboardingFlow />;
  }

  const getTitle = () => {
    switch (activeTab) {
      case 'home':
        return 'Home';
      case 'tuition':
        return 'Tuition';
      case 'gym':
        return 'Gym';
      case 'todo':
        return 'To-do';
      case 'projects':
        return 'Projects';
      case 'money':
        return 'Money Management';
      default:
        return 'Aetheris OS';
    }
  };

  return (
    <div className="relative min-h-screen bg-[#070b12] text-[#edf5ff] overflow-x-hidden selection:bg-[#35d9ff] selection:text-[#003641]">
      {/* Top iOS Navigation Bar */}
      <IOSStatusBar title={getTitle()} />

      {/* Screen Views with Animated Transition */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="w-full"
        >
          {activeTab === 'home' && <HomeScreen />}
          {activeTab === 'tuition' && <TuitionScreen />}
          {activeTab === 'gym' && <GymScreen />}
          {activeTab === 'todo' && <TodoScreen />}
          {activeTab === 'projects' && <ProjectsScreen />}
          {activeTab === 'money' && <MoneyManagementScreen />}
        </motion.div>
      </AnimatePresence>

      {/* Bottom iOS Navigation Bar */}
      <BottomNavigation />

      {/* Global Modals */}
      <GeminiModal />
      <ProfileSettingsModal />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainAppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
