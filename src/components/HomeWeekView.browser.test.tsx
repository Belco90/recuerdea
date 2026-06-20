import type { MemoryItem, WeekMemories } from '#/lib/memories/pcloud.server'

import { describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { render } from '../../test/test-utils'
import { HomeWeekView } from './HomeWeekView'

function img(uuid: string, captureDate: string): MemoryItem {
	return {
		kind: 'image',
		uuid,
		name: `${uuid}.jpg`,
		captureDate,
		width: 1000,
		height: 800,
		place: null,
		thumbUrl: `https://example.test/${uuid}-t.jpg`,
		lightboxUrl: `https://example.test/${uuid}-l.jpg`,
	}
}

// Week of 2026-06-15 (Mon) → 2026-06-21 (Sun); Wednesday (index 2) is today.
// Wednesday holds two memories across two years; every other day is empty.
const week: WeekMemories = {
	todayIndex: 2,
	days: [
		{ year: 2026, month: 6, day: 15, memories: [] },
		{ year: 2026, month: 6, day: 16, memories: [] },
		{
			year: 2026,
			month: 6,
			day: 17,
			memories: [img('a', '2024-06-17T10:00:00.000Z'), img('b', '2019-06-17T10:00:00.000Z')],
		},
		{ year: 2026, month: 6, day: 18, memories: [] },
		{ year: 2026, month: 6, day: 19, memories: [] },
		{ year: 2026, month: 6, day: 20, memories: [] },
		{ year: 2026, month: 6, day: 21, memories: [] },
	],
}

describe('HomeWeekView', () => {
	it('shows today (the default selection) and its memories on mount', async () => {
		await render(<HomeWeekView week={week} />)
		const wed = page.getByRole('button', { name: 'miércoles 17 de junio (hoy)' }).element()
		expect(wed.getAttribute('aria-pressed')).toBe('true')
		await expect.element(page.getByText('2 recuerdos · 2 años')).toBeVisible()
	})

	it('switches the timeline to another day when its button is tapped', async () => {
		await render(<HomeWeekView week={week} />)
		// Monday (June 15) is empty → its empty state appears.
		await userEvent.click(page.getByRole('button', { name: 'lunes 15 de junio' }))
		await expect.element(page.getByText('Hoy, nada de nada.')).toBeVisible()
		// Back to Wednesday → the memories return.
		await userEvent.click(page.getByRole('button', { name: 'miércoles 17 de junio (hoy)' }))
		await expect.element(page.getByText('2 recuerdos · 2 años')).toBeVisible()
	})
})
