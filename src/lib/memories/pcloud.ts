import { createServerFn } from '@tanstack/react-start'

import type { WeekMemories } from './pcloud.server'

import { getSpainWeek } from '../utils/spain-today'

export const getWeekMemories = createServerFn({ method: 'GET' }).handler(
	async (): Promise<WeekMemories> => {
		// Hard auth gate — every API endpoint in this app requires authentication.
		const { loadServerUser } = await import('../auth/auth.server')
		const user = await loadServerUser()
		if (!user) throw new Error('unauthenticated')

		const week = getSpainWeek()
		const { fetchWeekMemories } = await import('./pcloud.server')
		return fetchWeekMemories(week)
	},
)
