import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { AppSection } from '../../types';
import { motion, AnimatePresence } from 'motion/react';
import { triggerHaptic } from '../../utils/haptics';
import { sendEmailVerification } from 'firebase/auth';
import {
  requestNotificationPermission,
  displaySystemNotification,
  getMotivationalMessage,
} from '../../services/notificationService';

export const ProfileSettingsModal: React.FC = () => {
  const {
    isProfileModalOpen,
    setIsProfileModalOpen,
    preferences,
    updatePreferences,
    resetOnboarding,
    exportBackup,
    importBackup,
    resetAllData,
    notificationPreferences,
    updateNotificationPreferences,
    currentUser,
    syncStatus,
    syncError,
    logout,
    sendPasswordResetForCurrentUser,
  } = useApp();

  const [nameInput, setNameInput] = useState(preferences.name);
  const [gymTarget, setGymTarget] = useState(preferences.weeklyGymTarget || 4);
  const [saveNotice, setSaveNotice] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [testNotificationFeedback, setTestNotificationFeedback] = useState<string>('');

  // Active sections state
  const [enabledSections, setEnabledSections] = useState<AppSection[]>(
    preferences.enabledSections || ['home', 'tuition', 'gym', 'todo', 'money', 'projects']
  );

  useEffect(() => {
    if (isProfileModalOpen) {
      setNameInput(preferences.name || currentUser?.displayName || '');
      setGymTarget(preferences.weeklyGymTarget || 4);
      setEnabledSections(
        preferences.enabledSections || ['home', 'tuition', 'gym', 'todo', 'money', 'projects']
      );
      setAccountNotice('');
    }
  }, [isProfileModalOpen, preferences, currentUser]);

  if (!isProfileModalOpen) return null;

  const toggleSection = (sec: AppSection) => {
    if (sec === 'home') return; // Home remains always active
    setEnabledSections((prev: AppSection[]) =>
      prev.includes(sec) ? prev.filter((s: AppSection) => s !== sec) : [...prev, sec]
    );
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({
      name: nameInput.trim() || 'Explorer',
      weeklyGymTarget: Number(gymTarget) || 4,
      enabledSections: enabledSections.length > 0 ? enabledSections : ['home', 'tuition', 'gym', 'todo', 'money'],
    });
    setSaveNotice('Settings updated successfully.');
    setTimeout(() => setSaveNotice(''), 2500);
  };

  const handleExport = () => {
    const backup = exportBackup();
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `aetheris_os_backup_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = event => {
      try {
        const json = JSON.parse(event.target?.result as string);
        const success = importBackup(json);
        if (success) {
          setBackupNotice('Backup restored & syncing to your Cloud Vault.');
          setTimeout(() => {
            setBackupNotice('');
            setIsProfileModalOpen(false);
          }, 1500);
        } else {
          setBackupNotice('Invalid backup structure.');
        }
      } catch {
        setBackupNotice('Failed to parse JSON backup.');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmReset = () => {
    resetAllData();
    resetOnboarding();
    setShowResetConfirm(false);
    setIsProfileModalOpen(false);
  };

  const SECTION_OPTIONS: { id: AppSection; label: string; icon: string }[] = [
    { id: 'home', label: 'Command Home', icon: 'home' },
    { id: 'tuition', label: 'Academic & Tuition', icon: 'school' },
    { id: 'gym', label: 'Gym & Fitness', icon: 'fitness_center' },
    { id: 'todo', label: 'To-Do & Tasks', icon: 'checklist' },
    { id: 'money', label: 'Money Management (৳)', icon: 'account_balance_wallet' },
    { id: 'projects', label: 'Projects & Code', icon: 'layers' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={() => setIsProfileModalOpen(false)}
      />

      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 26, stiffness: 280 }}
        className="relative z-10 w-full max-w-lg bg-[#0c1320] border-t sm:border border-[#202c3d]/60 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl max-h-[88vh] flex flex-col space-y-4 overflow-y-auto"
      >
        <div className="w-12 h-1.5 bg-[#202c3d] rounded-full mx-auto" />

        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-[#202c3d]/40">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-full bg-[#162338] border border-[#202c3d] flex items-center justify-center text-[#edf5ff]">
              <span className="material-symbols-outlined text-[20px]">person</span>
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#edf5ff]">Account &amp; Settings</h3>
              <p className="font-mono text-xs text-[#91a2b8]">Aetheris OS • Cloud Synced</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsProfileModalOpen(false)}
            className="w-8 h-8 rounded-full bg-[#162338] flex items-center justify-center text-[#91a2b8] hover:text-[#edf5ff]"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Cloud Account Management Card */}
        {currentUser && (
          <div className="bg-[#090f19] p-4 rounded-2xl border border-[#202c3d]/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-[#35d9ff] uppercase font-semibold">
                Cloud Account
              </span>
              <span
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] border ${
                  syncStatus === 'offline'
                    ? 'bg-[#fb923c]/15 text-[#fb923c] border-[#fb923c]/40'
                    : syncStatus === 'syncing'
                    ? 'bg-[#35d9ff]/15 text-[#35d9ff] border-[#35d9ff]/40'
                    : syncStatus === 'error'
                    ? 'bg-[#ff5c78]/15 text-[#ff5c78] border-[#ff5c78]/40'
                    : 'bg-[#5cffb7]/15 text-[#5cffb7] border-[#5cffb7]/40'
                }`}
              >
                {syncStatus === 'offline'
                  ? 'Offline (Queued)'
                  : syncStatus === 'syncing'
                  ? 'Syncing...'
                  : syncStatus === 'error'
                  ? 'Sync Warning'
                  : 'Cloud Synced'}
              </span>
            </div>

            <div className="flex items-center justify-between bg-[#0c1320] p-3 rounded-xl border border-[#202c3d]/40">
              <div className="min-w-0 pr-2">
                <p className="text-xs font-semibold text-[#edf5ff] truncate">
                  {currentUser.displayName || preferences.name || 'Aetheris User'}
                </p>
                <p className="font-mono text-[11px] text-[#91a2b8] truncate">
                  {currentUser.email || 'Authenticated Session'}
                </p>
                <p className="font-mono text-[9px] text-[#91a2b8]/60 truncate mt-0.5">
                  UID: {currentUser.uid}
                </p>
              </div>
              {currentUser.emailVerified ? (
                <span className="font-mono text-[10px] text-[#5cffb7] shrink-0">Verified</span>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await sendEmailVerification(currentUser);
                      setAccountNotice('Verification email sent. Check your inbox.');
                    } catch {
                      setAccountNotice('Could not send verification email right now.');
                    }
                  }}
                  className="font-mono text-[10px] text-[#fb923c] hover:text-[#ffd29d] underline shrink-0"
                >
                  Verify Email
                </button>
              )}
            </div>

            {syncError && (
              <p className="text-[11px] text-[#ffb4c1] font-mono bg-[#ff5c78]/10 border border-[#ff5c78]/30 rounded-lg p-2">
                {syncError}
              </p>
            )}

            {accountNotice && (
              <p className="text-[11px] text-[#5cffb7] font-mono">{accountNotice}</p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  triggerHaptic('light');
                  try {
                    await sendPasswordResetForCurrentUser();
                    setAccountNotice(`Password reset link sent to ${currentUser.email}.`);
                  } catch (err: any) {
                    setAccountNotice(err?.message || 'Unable to send reset email.');
                  }
                }}
                className="py-2 rounded-xl bg-[#0c1320] border border-[#202c3d] hover:border-[#35d9ff]/50 text-[#edf5ff] font-mono text-[11px] flex items-center justify-center space-x-1.5 transition-all"
              >
                <span className="material-symbols-outlined text-[15px] text-[#35d9ff]">
                  lock_reset
                </span>
                <span>Reset Password</span>
              </button>

              <button
                type="button"
                disabled={isLoggingOut}
                onClick={async () => {
                  triggerHaptic('medium');
                  setIsLoggingOut(true);
                  try {
                    await logout();
                  } finally {
                    setIsLoggingOut(false);
                  }
                }}
                className="py-2 rounded-xl bg-[#ff5c78]/10 border border-[#ff5c78]/30 hover:bg-[#ff5c78]/20 text-[#ff5c78] font-mono text-[11px] font-semibold flex items-center justify-center space-x-1.5 transition-all disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[15px]">logout</span>
                <span>{isLoggingOut ? 'Signing Out...' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Profile Settings Form */}
        <form onSubmit={handleSaveProfile} className="space-y-3.5 bg-[#090f19] p-4 rounded-2xl border border-[#202c3d]/40">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-[#35d9ff] uppercase font-semibold">
              User Identity
            </span>
            {saveNotice && (
              <span className="text-xs text-[#5cffb7] font-mono">{saveNotice}</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col space-y-1">
              <label className="text-[10px] font-mono text-[#91a2b8]">DISPLAY NAME</label>
              <input
                type="text"
                value={nameInput}
                onChange={e => setNameInput(e.target.value)}
                className="bg-[#0c1320] border border-[#202c3d] rounded-lg px-3 py-1.5 text-xs text-[#edf5ff] focus:outline-none focus:border-[#35d9ff]"
              />
            </div>

            <div className="flex flex-col space-y-1">
              <label className="text-[10px] font-mono text-[#91a2b8]">WEEKLY GYM GOAL</label>
              <input
                type="number"
                min={1}
                max={7}
                value={gymTarget}
                onChange={e => setGymTarget(Number(e.target.value))}
                className="bg-[#0c1320] border border-[#202c3d] rounded-lg px-3 py-1.5 text-xs text-[#edf5ff] focus:outline-none focus:border-[#35d9ff]"
              />
            </div>
          </div>

          {/* Active Sections Manager */}
          <div className="space-y-2 pt-1 border-t border-[#202c3d]/30">
            <span className="font-mono text-[10px] text-[#35d9ff] uppercase font-semibold block">
              Active App Sections
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {SECTION_OPTIONS.map(sec => {
                const isActive = enabledSections.includes(sec.id);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => toggleSection(sec.id)}
                    className={`p-2 rounded-lg border text-left flex items-center justify-between text-xs transition-all ${
                      isActive
                        ? 'bg-[#162338] border-[#35d9ff]/50 text-[#edf5ff]'
                        : 'bg-[#0c1320] border-[#202c3d]/30 text-[#91a2b8]'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate">
                      <span className="material-symbols-outlined text-[16px] text-[#35d9ff]">
                        {sec.icon}
                      </span>
                      <span className="truncate">{sec.label}</span>
                    </div>
                    {isActive && (
                      <span className="material-symbols-outlined text-[14px] text-[#35d9ff]">
                        check
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#162338] hover:bg-[#1f314c] text-[#35d9ff] font-mono text-xs font-semibold transition-colors"
          >
            Save Changes
          </button>
        </form>

        {/* Motivational System Notifications */}
        <div className="bg-[#090f19] p-4 rounded-2xl border border-[#202c3d]/40 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="material-symbols-outlined text-[#35d9ff] text-[18px]">
                notifications_active
              </span>
              <span className="font-mono text-xs text-[#35d9ff] uppercase font-semibold">
                Daily System Notifications
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                updateNotificationPreferences({
                  enabled: !notificationPreferences.enabled,
                });
              }}
              className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                notificationPreferences.enabled ? 'bg-[#35d9ff]' : 'bg-[#1f314c]'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-[#070b12] transition-transform ${
                  notificationPreferences.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <p className="text-xs text-[#91a2b8] leading-relaxed">
            Sends 2 energetic, witty motivational reminders directly to your device notification bar each day.
          </p>

          {notificationPreferences.enabled && (
            <div className="space-y-3 pt-1 border-t border-[#202c3d]/30 font-mono text-xs">
              {/* Morning Notification Schedule */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-[#0c1320] border border-[#202c3d]/40">
                <div className="flex items-center space-x-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      updateNotificationPreferences({
                        morningEnabled: !notificationPreferences.morningEnabled,
                      });
                    }}
                    className={`w-4 h-4 rounded flex items-center justify-center border ${
                      notificationPreferences.morningEnabled
                        ? 'bg-[#35d9ff] border-[#35d9ff] text-[#003641]'
                        : 'border-[#91a2b8] text-transparent'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px] font-bold">check</span>
                  </button>
                  <div>
                    <span className="text-[#edf5ff] block font-sans text-xs">Morning Kickstart</span>
                    <span className="text-[10px] text-[#91a2b8]">Motivational wake-up prompt</span>
                  </div>
                </div>

                <input
                  type="time"
                  value={notificationPreferences.morningTime || '09:00'}
                  onChange={e => {
                    updateNotificationPreferences({ morningTime: e.target.value });
                  }}
                  className="bg-[#162338] border border-[#202c3d] rounded-lg px-2 py-1 text-xs text-[#35d9ff] focus:outline-none focus:border-[#35d9ff]"
                />
              </div>

              {/* Evening Notification Schedule */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-[#0c1320] border border-[#202c3d]/40">
                <div className="flex items-center space-x-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      updateNotificationPreferences({
                        eveningEnabled: !notificationPreferences.eveningEnabled,
                      });
                    }}
                    className={`w-4 h-4 rounded flex items-center justify-center border ${
                      notificationPreferences.eveningEnabled
                        ? 'bg-[#35d9ff] border-[#35d9ff] text-[#003641]'
                        : 'border-[#91a2b8] text-transparent'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px] font-bold">check</span>
                  </button>
                  <div>
                    <span className="text-[#edf5ff] block font-sans text-xs">Evening Debrief</span>
                    <span className="text-[10px] text-[#91a2b8]">Wrap-up & daily focus check</span>
                  </div>
                </div>

                <input
                  type="time"
                  value={notificationPreferences.eveningTime || '20:00'}
                  onChange={e => {
                    updateNotificationPreferences({ eveningTime: e.target.value });
                  }}
                  className="bg-[#162338] border border-[#202c3d] rounded-lg px-2 py-1 text-xs text-[#35d9ff] focus:outline-none focus:border-[#35d9ff]"
                />
              </div>

              {/* Sound toggle & Test Button */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    updateNotificationPreferences({
                      soundEnabled: !notificationPreferences.soundEnabled,
                    });
                  }}
                  className="flex items-center space-x-1.5 text-[11px] text-[#91a2b8] hover:text-[#edf5ff]"
                >
                  <span className="material-symbols-outlined text-[16px] text-[#35d9ff]">
                    {notificationPreferences.soundEnabled ? 'volume_up' : 'volume_off'}
                  </span>
                  <span>Alert Sound: {notificationPreferences.soundEnabled ? 'Enabled' : 'Muted'}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    triggerHaptic('selection');
                    const perm = await requestNotificationPermission();
                    if (perm === 'granted') {
                      const msg = getMotivationalMessage(new Date().getHours() < 13 ? 'morning' : 'evening');
                      displaySystemNotification('Aetheris OS Motivation ⚡', msg);
                      setTestNotificationFeedback('Test alert dispatched to system notification bar!');
                    } else if (perm === 'denied') {
                      setTestNotificationFeedback('Permission blocked in browser settings. Please allow notifications.');
                    } else {
                      setTestNotificationFeedback('Notification permission dismissed.');
                    }
                    setTimeout(() => setTestNotificationFeedback(''), 4000);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#35d9ff]/15 hover:bg-[#35d9ff]/25 text-[#35d9ff] border border-[#35d9ff]/30 text-xs font-mono active:scale-95 transition-all"
                >
                  Send Test Notification
                </button>
              </div>

              {testNotificationFeedback && (
                <p className="text-[10px] text-[#5cffb7] font-mono text-center pt-1 animate-pulse">
                  {testNotificationFeedback}
                </p>
              )}

              <p className="text-[10px] text-[#91a2b8]/70 italic pt-1 leading-normal font-sans">
                Note: Android delivers notifications directly. On iPhone, notifications require adding the web app to your Home Screen (iOS 16.4+).
              </p>
            </div>
          )}
        </div>

        {/* Cloud Sync & JSON Backup Tools */}
        <div className="bg-[#090f19] p-4 rounded-2xl border border-[#202c3d]/40 space-y-3">
          <span className="font-mono text-xs text-[#35d9ff] uppercase font-semibold block">
            Cloud Sync &amp; Portable Backup
          </span>
          <p className="text-xs text-[#91a2b8]">
            Your student profiles, attendance, payments, workouts, tasks, finances, and projects are synced live to Cloud Firestore under your personal account with offline caching. You can also export or restore a JSON snapshot anytime.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="py-2.5 rounded-xl bg-[#0c1320] border border-[#202c3d] hover:border-[#35d9ff]/50 text-[#edf5ff] font-mono text-xs flex items-center justify-center space-x-1.5 transition-all"
            >
              <span className="material-symbols-outlined text-[16px] text-[#35d9ff]">download</span>
              <span>Export JSON</span>
            </button>

            <label className="py-2.5 rounded-xl bg-[#0c1320] border border-[#202c3d] hover:border-[#35d9ff]/50 text-[#edf5ff] font-mono text-xs flex items-center justify-center space-x-1.5 transition-all cursor-pointer">
              <span className="material-symbols-outlined text-[16px] text-[#5cffb7]">upload</span>
              <span>Import JSON</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
          </div>

          {backupNotice && (
            <p className="text-[11px] font-mono text-[#5cffb7] text-center">{backupNotice}</p>
          )}
        </div>

        {/* Destructive Actions & App Reset */}
        <div className="bg-[#090f19] p-4 rounded-2xl border border-[#ff5c78]/20 space-y-2">
          <span className="font-mono text-xs text-[#ff5c78] uppercase font-semibold block">
            Danger Zone
          </span>
          <p className="text-xs text-[#91a2b8]">
            Reset the app to start over with a clean slate and re-launch the onboarding setup.
          </p>

          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="w-full py-2.5 rounded-xl bg-[#ff5c78]/10 text-[#ff5c78] border border-[#ff5c78]/30 font-mono text-xs font-semibold hover:bg-[#ff5c78]/20 transition-all flex items-center justify-center space-x-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">restart_alt</span>
            <span>Reset All App Data</span>
          </button>
        </div>

        {/* Reset Confirmation Modal */}
        <AnimatePresence>
          {showResetConfirm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                className="absolute inset-0 bg-black/80 backdrop-blur-sm"
                onClick={() => setShowResetConfirm(false)}
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative z-10 w-full max-w-sm bg-[#0c1320] border border-[#ff5c78]/50 rounded-2xl p-5 shadow-2xl space-y-4 text-center"
              >
                <div className="w-12 h-12 rounded-full bg-[#ff5c78]/15 text-[#ff5c78] mx-auto flex items-center justify-center">
                  <span className="material-symbols-outlined text-[28px]">warning</span>
                </div>
                <h4 className="text-base font-bold text-[#edf5ff]">Reset App Data?</h4>
                <p className="text-xs text-[#91a2b8] leading-relaxed">
                  This will delete all saved student profiles, attendance marks, payment receipts, tasks, and notes, returning the app to the initial setup screen. This cannot be undone.
                </p>

                <div className="flex space-x-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowResetConfirm(false)}
                    className="flex-1 py-2.5 rounded-xl bg-[#162338] text-[#91a2b8] font-mono text-xs hover:text-[#edf5ff]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="flex-1 py-2.5 rounded-xl bg-[#ff5c78] text-[#070b12] font-mono text-xs font-bold shadow-md hover:brightness-110"
                  >
                    Yes, Reset
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
