export interface DateFilterOption {
  label: string;
  date: Date;
  isToday: boolean;
}

export type TimeFilterOption = 'all' | 'morning' | 'afternoon' | 'evening';

/**
 * Generate date filter options for the next N days
 */
export function generateDateFilters(days: number = 7): DateFilterOption[] {
  const options: DateFilterOption[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 0; i < days; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);

    const label = formatDateLabel(date, i === 0);
    options.push({
      label,
      date,
      isToday: i === 0,
    });
  }

  return options;
}

/**
 * Format date label (e.g., "Wed 21", "Today")
 */
function formatDateLabel(date: Date, isToday: boolean): string {
  if (isToday) {
    return 'Today';
  }

  const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
  const dayNumber = date.getDate();

  return `${dayName} ${dayNumber}`;
}

/**
 * Check if a date is the same day as another date
 */
export function isSameDay(date1: Date, date2: Date): boolean {
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getDate() === date2.getDate()
  );
}

/**
 * Get start and end of day for a given date
 */
export function getDayBounds(date: Date): { start: Date; end: Date } {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);

  const end = new Date(date);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

/**
 * Get time of day category for a given hour (0-23)
 */
export function getTimeOfDay(hour: number): TimeFilterOption {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'evening'; // 22-4 is treated as evening/night
}

/**
 * Filter runs by date and time
 */
export function filterRunsByDateTime<T extends { start_time: string }>(
  runs: T[],
  selectedDate: Date | null,
  timeFilter: TimeFilterOption = 'all'
): T[] {
  let filtered = runs;

  // Filter by date
  if (selectedDate) {
    filtered = filtered.filter((run) => {
      const runDate = new Date(run.start_time);
      return isSameDay(runDate, selectedDate);
    });
  }

  // Filter by time of day
  if (timeFilter !== 'all') {
    filtered = filtered.filter((run) => {
      const runDate = new Date(run.start_time);
      const hour = runDate.getHours();
      return getTimeOfDay(hour) === timeFilter;
    });
  }

  return filtered;
}

/**
 * Format time filter label
 */
export function getTimeFilterLabel(filter: TimeFilterOption): string {
  switch (filter) {
    case 'all':
      return 'All Day';
    case 'morning':
      return 'Morning (5AM - 12PM)';
    case 'afternoon':
      return 'Afternoon (12PM - 5PM)';
    case 'evening':
      return 'Evening (5PM - 10PM)';
    default:
      return 'All Day';
  }
}
