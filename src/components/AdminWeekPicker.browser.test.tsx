import type { SourceFileItem, SourceWeekMedia } from '#/lib/admin/source-folder.server'

import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { render } from '../../test/test-utils'
import { AdminWeekPicker } from './AdminWeekPicker'

function file(fileid: number): SourceFileItem {
	return {
		fileid,
		name: `f-${fileid}.jpg`,
		kind: 'image',
		thumbUrl: `/api/admin/thumb/${fileid}`,
		created: '2024-05-15T09:00:00.000Z',
	}
}

// Week Mon 2026-05-11 … Sun 2026-05-17; Friday (index 4) is today.
const week: SourceWeekMedia = {
	todayIndex: 4,
	days: [
		{ year: 2026, month: 5, day: 11, files: [file(11)] },
		{ year: 2026, month: 5, day: 12, files: [] },
		{ year: 2026, month: 5, day: 13, files: [] },
		{ year: 2026, month: 5, day: 14, files: [] },
		{ year: 2026, month: 5, day: 15, files: [file(100), file(200)] },
		{ year: 2026, month: 5, day: 16, files: [] },
		{ year: 2026, month: 5, day: 17, files: [] },
	],
}

const baseProps = {
	week,
	picked: new Set<number>(),
	blocked: new Set<number>(),
	onToggle: vi.fn<(item: SourceFileItem) => void>(),
}

describe('AdminWeekPicker', () => {
	it('shows today (the default selection) with its files', async () => {
		await render(<AdminWeekPicker {...baseProps} />)
		const fri = page.getByRole('button', { name: 'viernes 15 de mayo (hoy)' }).element()
		expect(fri.getAttribute('aria-pressed')).toBe('true')
		await expect
			.element(page.getByRole('button', { name: /Seleccionar.*f-100\.jpg/ }))
			.toBeVisible()
	})

	it('switches to another day, then shows that weekday empty message', async () => {
		await render(<AdminWeekPicker {...baseProps} />)
		// Monday has one file.
		await userEvent.click(page.getByRole('button', { name: 'lunes 11 de mayo' }))
		await expect.element(page.getByRole('button', { name: /Seleccionar.*f-11\.jpg/ })).toBeVisible()
		// Tuesday is empty → its weekday-specific message.
		await userEvent.click(page.getByRole('button', { name: 'martes 12 de mayo' }))
		await expect
			.element(page.getByText('No hay fotos ni vídeos de martes en todo el archivo.'))
			.toBeVisible()
	})
})
