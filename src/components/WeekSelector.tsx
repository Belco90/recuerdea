import type { SpainWeekDay } from '#/lib/utils/spain-today'

import { spanishMonth } from '#/lib/utils/spanish-months'
import { SPANISH_WEEKDAY_INITIALS, SPANISH_WEEKDAYS } from '#/lib/utils/spanish-weekdays'
import { HStack, chakra } from '@chakra-ui/react'

const DayButton = chakra('button')

// Row of seven circular day buttons (L M X J V S D, Monday-first). The selected
// day is filled (`aria-pressed`); today stays outlined and `aria-current` so it
// remains findable after navigating to another day. Purely presentational — the
// caller owns the selection state.
export function WeekSelector({
	days,
	selectedIndex,
	todayIndex,
	onSelect,
}: {
	days: readonly SpainWeekDay[]
	selectedIndex: number
	todayIndex: number
	onSelect: (index: number) => void
}) {
	return (
		<HStack
			role="group"
			aria-label="Días de la semana"
			gap={{ base: 1.5, md: 2 }}
			justify="center"
			flexWrap="wrap"
		>
			{days.map((day, i) => {
				const isSelected = i === selectedIndex
				const isToday = i === todayIndex
				const label = `${SPANISH_WEEKDAYS[i]} ${day.day} de ${spanishMonth(day.month - 1)}${
					isToday ? ' (hoy)' : ''
				}`
				return (
					<DayButton
						key={`${day.year}-${day.month}-${day.day}`}
						type="button"
						aria-label={label}
						aria-pressed={isSelected}
						aria-current={isToday ? 'date' : undefined}
						onClick={() => onSelect(i)}
						w={{ base: '38px', md: '44px' }}
						h={{ base: '38px', md: '44px' }}
						flexShrink={0}
						borderRadius="full"
						borderWidth={isToday && !isSelected ? '2px' : '1px'}
						borderColor={isSelected || isToday ? 'accent.500' : 'line'}
						bg={isSelected ? 'accent.500' : 'paper'}
						color={isSelected ? 'white' : 'ink'}
						fontFamily="mono"
						fontSize={{ base: '14px', md: '15px' }}
						fontWeight={600}
						cursor="pointer"
						transition="background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease"
						_hover={isSelected ? {} : { borderColor: 'accent.300', transform: 'translateY(-1px)' }}
						_focusVisible={{
							outline: '2px solid',
							outlineColor: 'accent.500',
							outlineOffset: '2px',
						}}
					>
						{SPANISH_WEEKDAY_INITIALS[i]}
					</DayButton>
				)
			})}
		</HStack>
	)
}
