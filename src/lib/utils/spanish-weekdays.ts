// Monday-first, matching the app's `startOfWeek={1}` convention. "X" stands in
// for miércoles to keep each initial unique (martes already claims "M").
export const SPANISH_WEEKDAY_INITIALS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const

export const SPANISH_WEEKDAYS = [
	'lunes',
	'martes',
	'miércoles',
	'jueves',
	'viernes',
	'sábado',
	'domingo',
] as const
