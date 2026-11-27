import { TaskItem } from '../types';

export type ProductivityStage =
  | 'excellent'        // 80–100% complete (Dark Green)
  | 'good'             // 60–79% complete (Light Green)
  | 'moderate'         // 40–59% complete (Yellow)
  | 'partial'          // 20–39% complete (Orange)
  | 'needs_attention'  // 0–19% complete (Red)
  | 'neutral'          // No tasks / future date without completion judgment
  | 'future_scheduled'; // Future date with planned tasks

export interface DayProductivity {
  date: string;
  totalEligible: number;
  completed: number;
  percentage: number;
  stage: ProductivityStage;
  label: string;
  isFuture: boolean;
  isToday: boolean;
  hasTasks: boolean;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dotColor: string;
  cellBg: string;
  cellBorder: string;
  textColor: string;
}

/**
 * Returns eligible daily tasks for a given date string YYYY-MM-DD.
 * By specification, only includes daily tasks belonging to that date.
 */
export function getEligibleTasksForDate(tasks: TaskItem[], dateStr: string, todayStr: string): TaskItem[] {
  return tasks.filter(task => {
    // Only daily tasks count toward daily productivity percentage
    if (task.period !== 'daily') return false;

    if (task.dueDate === dateStr) return true;

    // Backward-compatibility: if task has no dueDate and the date is today, attribute to today
    if (!task.dueDate && dateStr === todayStr) return true;

    return false;
  });
}

/**
 * Calculates the exact productivity metrics and 5-stage color classification
 * for any given date based on actual saved tasks:
 * - 80–100%: Dark Green
 * - 60–79%: Light Green
 * - 40–59%: Yellow
 * - 20–39%: Orange
 * - 0–19%: Red
 */
export function calculateDayProductivity(
  tasks: TaskItem[],
  dateStr: string,
  todayStr: string
): DayProductivity {
  const eligible = getEligibleTasksForDate(tasks, dateStr, todayStr);
  const totalEligible = eligible.length;
  const completed = eligible.filter(t => t.completed).length;
  const isFuture = dateStr > todayStr;
  const isToday = dateStr === todayStr;
  const hasTasks = totalEligible > 0;

  // Handle future dates: neutral calendar appearance without implying unproductivity
  if (isFuture) {
    return {
      date: dateStr,
      totalEligible,
      completed,
      percentage: totalEligible > 0 ? Math.round((completed / totalEligible) * 100) : 0,
      stage: totalEligible > 0 ? 'future_scheduled' : 'neutral',
      label: totalEligible > 0 ? `${totalEligible} Scheduled` : 'No Tasks',
      isFuture: true,
      isToday: false,
      hasTasks,
      badgeBg: 'bg-[#162338]/60',
      badgeText: 'text-[#91a2b8]',
      badgeBorder: 'border-[#202c3d]',
      dotColor: totalEligible > 0 ? 'bg-[#35d9ff]' : 'bg-transparent',
      cellBg: 'bg-[#090f19]/40 hover:bg-[#162338]/50',
      cellBorder: 'border-[#202c3d]/30',
      textColor: 'text-[#91a2b8]',
    };
  }

  // Handle days with zero recorded tasks: neutral dark gray
  if (totalEligible === 0) {
    return {
      date: dateStr,
      totalEligible: 0,
      completed: 0,
      percentage: 0,
      stage: 'neutral',
      label: 'No Tasks',
      isFuture: false,
      isToday,
      hasTasks: false,
      badgeBg: 'bg-[#0c1320]',
      badgeText: 'text-[#91a2b8]',
      badgeBorder: 'border-[#202c3d]/40',
      dotColor: 'bg-transparent',
      cellBg: 'bg-[#090f19]/60 hover:bg-[#162338]/50',
      cellBorder: 'border-[#202c3d]/30',
      textColor: isToday ? 'text-[#35d9ff]' : 'text-[#91a2b8]',
    };
  }

  // Completion calculation: (completed / total) * 100
  const percentage = Math.round((completed / totalEligible) * 100);

  // Stage 1 — 80–100%: Dark Green
  if (percentage >= 80) {
    return {
      date: dateStr,
      totalEligible,
      completed,
      percentage,
      stage: 'excellent',
      label: 'Excellent',
      isFuture: false,
      isToday,
      hasTasks: true,
      badgeBg: 'bg-[#15803d]/25',
      badgeText: 'text-[#4ade80]',
      badgeBorder: 'border-[#16a34a]/50',
      dotColor: 'bg-[#15803d]',
      cellBg: 'bg-[#15803d]/30 hover:bg-[#15803d]/40',
      cellBorder: 'border-[#16a34a]/55',
      textColor: 'text-[#22c55e]',
    };
  }

  // Stage 2 — 60–79%: Light Green
  if (percentage >= 60) {
    return {
      date: dateStr,
      totalEligible,
      completed,
      percentage,
      stage: 'good',
      label: 'Good',
      isFuture: false,
      isToday,
      hasTasks: true,
      badgeBg: 'bg-[#86efac]/15',
      badgeText: 'text-[#86efac]',
      badgeBorder: 'border-[#86efac]/40',
      dotColor: 'bg-[#86efac]',
      cellBg: 'bg-[#86efac]/12 hover:bg-[#86efac]/22',
      cellBorder: 'border-[#86efac]/35',
      textColor: 'text-[#86efac]',
    };
  }

  // Stage 3 — 40–59%: Yellow
  if (percentage >= 40) {
    return {
      date: dateStr,
      totalEligible,
      completed,
      percentage,
      stage: 'moderate',
      label: 'Moderate',
      isFuture: false,
      isToday,
      hasTasks: true,
      badgeBg: 'bg-[#facc15]/15',
      badgeText: 'text-[#facc15]',
      badgeBorder: 'border-[#facc15]/40',
      dotColor: 'bg-[#facc15]',
      cellBg: 'bg-[#facc15]/10 hover:bg-[#facc15]/20',
      cellBorder: 'border-[#facc15]/30',
      textColor: 'text-[#facc15]',
    };
  }

  // Stage 4 — 20–39%: Orange
  if (percentage >= 20) {
    return {
      date: dateStr,
      totalEligible,
      completed,
      percentage,
      stage: 'partial',
      label: 'Partial',
      isFuture: false,
      isToday,
      hasTasks: true,
      badgeBg: 'bg-[#fb923c]/15',
      badgeText: 'text-[#fb923c]',
      badgeBorder: 'border-[#fb923c]/40',
      dotColor: 'bg-[#fb923c]',
      cellBg: 'bg-[#fb923c]/10 hover:bg-[#fb923c]/20',
      cellBorder: 'border-[#fb923c]/30',
      textColor: 'text-[#fb923c]',
    };
  }

  // Stage 5 — 0–19%: Red
  return {
    date: dateStr,
    totalEligible,
    completed,
    percentage,
    stage: 'needs_attention',
    label: 'Needs Attention',
    isFuture: false,
    isToday,
    hasTasks: true,
    badgeBg: 'bg-[#ff5c78]/15',
    badgeText: 'text-[#ff5c78]',
    badgeBorder: 'border-[#ff5c78]/40',
    dotColor: 'bg-[#ff5c78]',
    cellBg: 'bg-[#ff5c78]/10 hover:bg-[#ff5c78]/20',
    cellBorder: 'border-[#ff5c78]/30',
    textColor: 'text-[#ff5c78]',
  };
}
