import { describe, expect, it } from 'vitest'

import { getSpainWeek, getTodayInSpain, getTomorrowInSpain, spainMonthDay } from './spain-today'

describe('getTodayInSpain', () => {
	it('uses Europe/Madrid day when UTC is still previous day', () => {
		const result = getTodayInSpain(new Date('2026-05-15T22:30:00.000Z'))
		expect(result).toEqual({ month: 5, day: 16 })
	})

	it('matches same day when UTC and Europe/Madrid share calendar day', () => {
		const result = getTodayInSpain(new Date('2026-05-15T12:30:00.000Z'))
		expect(result).toEqual({ month: 5, day: 15 })
	})
})

describe('getTomorrowInSpain', () => {
	it('returns the next calendar day for a midday instant', () => {
		expect(getTomorrowInSpain(new Date('2026-05-15T12:30:00.000Z'))).toEqual({ month: 5, day: 16 })
	})

	it('rolls over the end of the month', () => {
		expect(getTomorrowInSpain(new Date('2026-01-31T12:00:00.000Z'))).toEqual({ month: 2, day: 1 })
	})

	it('rolls over the end of the year', () => {
		// Midday Dec 31 is Dec 31 in Madrid → tomorrow is Jan 1.
		expect(getTomorrowInSpain(new Date('2026-12-31T12:00:00.000Z'))).toEqual({ month: 1, day: 1 })
	})

	it('uses the Madrid day past midnight (late UTC rolls the year already)', () => {
		// 23:30Z on Dec 31 is already 00:30 Jan 1 in Madrid → tomorrow is Jan 2.
		expect(getTomorrowInSpain(new Date('2026-12-31T23:30:00.000Z'))).toEqual({ month: 1, day: 2 })
	})

	it('uses the Madrid calendar day when UTC is still the previous day', () => {
		// 22:30Z on May 15 is already May 16 in Madrid → tomorrow is May 17.
		expect(getTomorrowInSpain(new Date('2026-05-15T22:30:00.000Z'))).toEqual({ month: 5, day: 17 })
	})
})

describe('spainMonthDay', () => {
	it('derives month-day from an ISO instant in Madrid', () => {
		expect(spainMonthDay('2026-05-15T12:30:00.000Z')).toEqual({ month: 5, day: 15 })
	})

	it('uses the Madrid day for a late-UTC instant that rolls to the next day', () => {
		expect(spainMonthDay('2026-05-15T22:30:00.000Z')).toEqual({ month: 5, day: 16 })
	})

	it('returns null for null input', () => {
		expect(spainMonthDay(null)).toBeNull()
	})

	it('returns null for an unparseable instant', () => {
		expect(spainMonthDay('not-a-date')).toBeNull()
	})
})

describe('getSpainWeek', () => {
	it('returns the Monday→Sunday week with today in the middle', () => {
		// 2026-06-17 is a Wednesday in Madrid.
		const week = getSpainWeek(new Date('2026-06-17T10:00:00.000Z'))
		expect(week.todayIndex).toBe(2)
		expect(week.days).toEqual([
			{ year: 2026, month: 6, day: 15 },
			{ year: 2026, month: 6, day: 16 },
			{ year: 2026, month: 6, day: 17 },
			{ year: 2026, month: 6, day: 18 },
			{ year: 2026, month: 6, day: 19 },
			{ year: 2026, month: 6, day: 20 },
			{ year: 2026, month: 6, day: 21 },
		])
	})

	it('puts Monday at index 0', () => {
		// 2026-06-15 is a Monday.
		const week = getSpainWeek(new Date('2026-06-15T10:00:00.000Z'))
		expect(week.todayIndex).toBe(0)
		expect(week.days[0]).toEqual({ year: 2026, month: 6, day: 15 })
	})

	it('puts Sunday last (Monday-first week)', () => {
		// 2026-06-21 is a Sunday.
		const week = getSpainWeek(new Date('2026-06-21T10:00:00.000Z'))
		expect(week.todayIndex).toBe(6)
		expect(week.days[6]).toEqual({ year: 2026, month: 6, day: 21 })
	})

	it('rolls over a month boundary within the week', () => {
		// 2026-07-01 (Wed); its week starts Mon 2026-06-29.
		const week = getSpainWeek(new Date('2026-07-01T10:00:00.000Z'))
		expect(week.todayIndex).toBe(2)
		expect(week.days[0]).toEqual({ year: 2026, month: 6, day: 29 })
		expect(week.days[2]).toEqual({ year: 2026, month: 7, day: 1 })
		expect(week.days[6]).toEqual({ year: 2026, month: 7, day: 5 })
	})

	it('carries each day its own year across a year boundary', () => {
		// 2025-12-31 (Wed); week spans Mon 2025-12-29 → Sun 2026-01-04.
		const week = getSpainWeek(new Date('2025-12-31T10:00:00.000Z'))
		expect(week.todayIndex).toBe(2)
		expect(week.days.map((d) => d.year)).toEqual([2025, 2025, 2025, 2026, 2026, 2026, 2026])
		expect(week.days[2]).toEqual({ year: 2025, month: 12, day: 31 })
		expect(week.days[3]).toEqual({ year: 2026, month: 1, day: 1 })
	})

	it('anchors on the Madrid day when a late-UTC instant has rolled over', () => {
		// 22:30Z on Sat 2026-06-20 is already 00:30 Sun 2026-06-21 in Madrid (CEST).
		const week = getSpainWeek(new Date('2026-06-20T22:30:00.000Z'))
		expect(week.todayIndex).toBe(6)
		expect(week.days[6]).toEqual({ year: 2026, month: 6, day: 21 })
	})

	it('always returns exactly seven consecutive days', () => {
		const week = getSpainWeek(new Date('2026-02-26T10:00:00.000Z'))
		expect(week.days).toHaveLength(7)
		for (let i = 1; i < week.days.length; i++) {
			const prev = week.days[i - 1]
			const cur = week.days[i]
			const prevMs = Date.UTC(prev.year, prev.month - 1, prev.day)
			const curMs = Date.UTC(cur.year, cur.month - 1, cur.day)
			expect(curMs - prevMs).toBe(86_400_000)
		}
	})
})
