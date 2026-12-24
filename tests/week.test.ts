import { describe, expect, it } from 'vitest';
import { addDays, addWeeks, daysOfWeek, localDate, weekLabel, weekStart } from '../src/domain/week';

describe('weeks', () => {
  it('starts on Monday', () => {
    expect(weekStart('2026-12-23')).toBe('2026-12-21'); // Wednesday
    expect(weekStart('2026-12-21')).toBe('2026-12-21'); // Monday
    expect(weekStart('2026-12-27')).toBe('2026-12-21'); // Sunday
  });

  it('crosses months, years and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addWeeks('2026-12-28', 1)).toBe('2027-01-04');
    expect(addWeeks('2027-03-22', 1)).toBe('2027-03-29'); // clocks go forward on 28 March
    expect(daysOfWeek('2027-03-22')).toHaveLength(7);
    expect(daysOfWeek('2027-03-22')[6]).toBe('2027-03-28');
  });

  it('uses the date on the phone, not the date in Greenwich', () => {
    expect(localDate(new Date(2026, 11, 23, 0, 30))).toBe('2026-12-23');
    expect(localDate(new Date(2026, 11, 23, 23, 30))).toBe('2026-12-23');
  });

  it('labels weeks in plain English', () => {
    expect(weekLabel('2026-12-21')).toBe('21 to 27 Dec');
    expect(weekLabel('2026-12-28')).toBe('28 Dec to 3 Jan');
  });
});
