import { describe, expect, it } from 'vitest';
import { spending } from '../src/domain/spending';

const on = (date: string, pence: number, country: 'UK' | 'IT' = 'IT') => ({ date, pence, country });
// Thursday. The week began on Monday 21 December.
const TODAY = '2026-12-24';

describe('spending', () => {
  it('adds up this week, from Monday, and this month', () => {
    const s = spending([on('2026-12-20', 1000), on('2026-12-21', 2000), on('2026-12-24', 300), on('2026-11-30', 9000)], 'IT', TODAY);
    expect(s).toMatchObject({ week: 2300, lastWeek: 1000, month: 3300, lastMonth: 9000 });
  });

  it('never adds pounds to euros', () => {
    const s = spending([on('2026-12-24', 300), on('2026-12-24', 5000, 'UK')], 'IT', TODAY);
    expect(s.week).toBe(300);
    expect(spending([on('2026-12-24', 5000, 'UK')], 'IT', TODAY).month).toBe(0);
  });

  it('gives the last eight weeks, oldest first, with empty ones as nothing', () => {
    const { weeks } = spending([on('2026-12-24', 300), on('2026-12-08', 700), on('2026-10-01', 1)], 'IT', TODAY);
    expect(weeks).toHaveLength(8);
    expect(weeks[0]).toEqual({ start: '2026-11-02', pence: 0 });
    expect(weeks[5]).toEqual({ start: '2026-12-07', pence: 700 });
    expect(weeks[7]).toEqual({ start: '2026-12-21', pence: 300 });
  });

  it('counts January as the month after December', () => {
    expect(spending([on('2026-12-31', 500), on('2027-01-01', 200)], 'IT', '2027-01-02')).toMatchObject({
      month: 200, lastMonth: 500, week: 700,
    });
  });
});
