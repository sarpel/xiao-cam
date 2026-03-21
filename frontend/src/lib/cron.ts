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
    // Split by commas for combined lists like "1-3,5,7"
    const tokens = dayField.split(',').map(t => t.trim());

    for (const token of tokens) {
      // Handle all days wildcard
      if (token === '*') {
        days.push(0, 1, 2, 3, 4, 5, 6);
        continue;
      }

      // Handle ranges like "1-5" or reversed "5-1"
      if (token.includes('-')) {
        const [startStr, endStr] = token.split('-');
        const start = Number(startStr.trim());
        const end = Number(endStr.trim());

        // Validate both parts are numbers
        if (Number.isNaN(start) || Number.isNaN(end)) {
          continue;
        }

        // Handle reversed ranges by swapping if needed
        const rangeStart = Math.min(start, end);
        const rangeEnd = Math.max(start, end);

        for (let i = rangeStart; i <= rangeEnd; i++) {
          days.push(i);
        }
      } else {
        // Handle single day numbers
        const dayNum = Number(token);
        if (Number.isFinite(dayNum) && !Number.isNaN(dayNum)) {
          days.push(dayNum);
        }
        // Ignore NaN entries
      }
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
  // Validate startTime before building cron
  const startTimeParts = startTime.split(':');
  if (startTimeParts.length !== 2) {
    throw new Error(`Invalid startTime format: "${startTime}". Expected "HH:MM".`);
  }

  const hh = Number(startTimeParts[0]);
  const mm = Number(startTimeParts[1]);

  if (!Number.isFinite(hh) || !Number.isFinite(mm)) {
    throw new Error(`Invalid time values in startTime: "${startTime}". Hours and minutes must be numbers.`);
  }

  if (hh < 0 || hh > 23) {
    throw new Error(`Invalid hour in startTime: "${startTime}". Hour must be 0-23.`);
  }

  if (mm < 0 || mm > 59) {
    throw new Error(`Invalid minute in startTime: "${startTime}". Minute must be 0-59.`);
  }

  // Sort and format days
  const sortedDays = [...days].sort((a, b) => a - b);

  // Convert to cron day format
  let dayField: string;
  if (sortedDays.length === 7) {
    dayField = '*';
  } else if (sortedDays.length === 5) {
    // Verify we have exactly weekdays 1-5 with no duplicates
    const uniqueDays = Array.from(new Set(sortedDays)).sort((a, b) => a - b);
    if (uniqueDays.length === 5 && uniqueDays.every((d, i) => d === i + 1)) {
      dayField = '1-5'; // Weekdays shorthand
    } else {
      dayField = sortedDays.join(',');
    }
  } else {
    dayField = sortedDays.join(',');
  }

  return `${mm} ${hh} * * ${dayField}`;
}
