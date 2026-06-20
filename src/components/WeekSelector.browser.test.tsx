import type { SpainWeekDay } from '#/lib/utils/spain-today'

import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { render } from '../../test/test-utils'
import { WeekSelector } from './WeekSelector'

// Week of 2026-06-15 (Mon) → 2026-06-21 (Sun); Wednesday (index 2) is "today".
const days: SpainWeekDay[] = [
	{ year: 2026, month: 6, day: 15 },
	{ year: 2026, month: 6, day: 16 },
	{ year: 2026, month: 6, day: 17 },
	{ year: 2026, month: 6, day: 18 },
	{ year: 2026, month: 6, day: 19 },
	{ year: 2026, month: 6, day: 20 },
	{ year: 2026, month: 6, day: 21 },
]

const baseProps = {
	days,
	selectedIndex: 2,
	todayIndex: 2,
	onSelect: vi.fn<(index: number) => void>(),
}

describe('WeekSelector', () => {
	it('renders the seven Spanish initials in Monday-first order', async () => {
		await render(<WeekSelector {...baseProps} />)
		const buttons = page.getByRole('button').elements()
		expect(buttons.map((b) => b.textContent)).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D'])
	})

	it('marks only the selected day with aria-pressed=true', async () => {
		await render(<WeekSelector {...baseProps} selectedIndex={2} />)
		const buttons = page.getByRole('button').elements()
		expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
			'false',
			'false',
			'true',
			'false',
			'false',
			'false',
			'false',
		])
	})

	it('exposes a Spanish accessible name with weekday and date', async () => {
		await render(<WeekSelector {...baseProps} />)
		await expect
			.element(page.getByRole('button', { name: 'miércoles 17 de junio (hoy)' }))
			.toBeVisible()
		await expect.element(page.getByRole('button', { name: 'lunes 15 de junio' })).toBeVisible()
	})

	it('marks today with aria-current="date" even when another day is selected', async () => {
		await render(<WeekSelector {...baseProps} selectedIndex={0} todayIndex={2} />)
		const today = page.getByRole('button', { name: 'miércoles 17 de junio (hoy)' }).element()
		expect(today.getAttribute('aria-current')).toBe('date')
		const monday = page.getByRole('button', { name: 'lunes 15 de junio' }).element()
		expect(monday.getAttribute('aria-current')).toBe(null)
	})

	it('calls onSelect with the tapped index', async () => {
		const onSelect = vi.fn<(index: number) => void>()
		await render(<WeekSelector {...baseProps} onSelect={onSelect} />)
		await userEvent.click(page.getByRole('button', { name: 'viernes 19 de junio' }))
		expect(onSelect).toHaveBeenCalledWith(4)
	})
})
