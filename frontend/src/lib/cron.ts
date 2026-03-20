export const STREAM_SOURCE = 'esp32cam';
export const STREAM_SOURCE_FULL = 'esp32cam_full';
export const GO2RTC_API_BASE = '/stream';

/**
 * Parse a cron expression into days of week and start time
 * Expected format: "0 mm hh * * d" (minutes hours * * days)
 * Example: "0 30 9 * * 1-5" -> days: [1,2,3,4,5], startTime: "09:30"
 */
export function parseCron(cron: string): { days: number[]; startTime: string } {
  const parts = cron.split(' ');
  if (parts.length !== 5 && parts.length !== 6) {
    // Default to weekdays at 9am if parsing fails
    return { days: [1, 2, 3, 4, 5], startTime: '09:00' };
  }

  const minute = parts.length === 6 ? parts[1] : parts[0];
  const hour = parts.length === 6 ? parts[2] : parts[1];
  const dayField = parts.length === 6 ? parts[5] : parts[4];

  // Parse days (0-6, where 0 is Sunday)
  const days: number[] = [];
  if (dayField) {
    // Handle ranges like "1-5"
    if (dayField.includes('-')) {
      const [start, end] = dayField.split('-').map(Number);
      for (let i = start; i <= end; i++) {
        days.push(i);
      }
    } else if (dayField.includes(',')) {
      // Handle lists like "1,3,5"
      days.push(...dayField.split(',').map(Number));
    } else if (dayField === '*') {
      // All days
      days.push(0, 1, 2, 3, 4, 5, 6);
    } else {
      days.push(Number(dayField));
    }
  }

  // Format time as HH:mm
  const hh = hour.padStart(2, '0');
  const mm = minute.padStart(2, '0');
  const startTime = `${hh}:${mm}`;

  return { days, startTime };
}

/**
 * Convert days array and start time to cron expression
 * Example: days: [1,2,3,4,5], startTime: "09:30" -> "30 9 * * 1-5"
 */
export function toCron(days: number[], startTime: string): string {
  const [hh, mm] = startTime.split(':').map(Number);
  
  // Sort and format days
  const sortedDays = [...days].sort((a, b) => a - b);
  
  // Convert to cron day format
  let dayField: string;
  if (sortedDays.length === 7) {
    dayField = '*';
  } else if (sortedDays.length === 5 && sortedDays[0] === 1 && sortedDays[4] === 5) {
    dayField = '1-5'; // Weekdays shorthand
  } else {
    dayField = sortedDays.join(',');
  }

  return `${mm} ${hh} * * ${dayField}`;
}
