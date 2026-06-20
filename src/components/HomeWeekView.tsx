import type { WeekMemories } from '#/lib/memories/pcloud.server'

import { EmptyState } from '#/components/EmptyState'
import { Hero } from '#/components/Hero'
import { Lightbox } from '#/components/Lightbox'
import { Timeline } from '#/components/Timeline'
import { WeekSelector } from '#/components/WeekSelector'
import { YearSection } from '#/components/YearSection'
import { groupMemoriesByYear } from '#/lib/memories/memory-grouping'
import { spanishMonth } from '#/lib/utils/spanish-months'
import { Box, Container } from '@chakra-ui/react'
import { useState } from 'react'

type LightboxState = { yearIndex: number; idx: number }

// The home feed for the whole current week. The day selector switches which
// day's memories render — all seven days arrive in `week`, so switching is pure
// client state (no fetch). Today is selected by default.
export function HomeWeekView({ week }: { week: WeekMemories }) {
	const [selectedIndex, setSelectedIndex] = useState(week.todayIndex)
	const [lightbox, setLightbox] = useState<LightboxState | null>(null)

	const day = week.days[selectedIndex]
	if (!day) return null

	const dayDisplay = { day: day.day, month: spanishMonth(day.month - 1), year: day.year }
	const groups = groupMemoriesByYear(day.memories, day)

	function handleSelect(index: number) {
		setSelectedIndex(index)
		// The lightbox indexes the selected day's year-groups — drop it on switch.
		setLightbox(null)
	}

	function handleOpen(year: number, idx: number) {
		const yearIndex = groups.findIndex((g) => g.year === year)
		if (yearIndex >= 0) setLightbox({ yearIndex, idx })
	}

	const activeGroup = lightbox ? groups[lightbox.yearIndex] : null

	return (
		<Container as="main" maxW="1080px" px={{ base: 4, md: 4.5 }} pt={8} pb={20}>
			<Box pt={1} pb={2}>
				<WeekSelector
					days={week.days}
					selectedIndex={selectedIndex}
					todayIndex={week.todayIndex}
					onSelect={handleSelect}
				/>
			</Box>
			<Hero today={dayDisplay} totalItems={day.memories.length} groupCount={groups.length} />
			{groups.length === 0 ? (
				<EmptyState today={dayDisplay} />
			) : (
				<Timeline>
					{groups.map((group) => (
						<YearSection key={group.year} group={group} onOpen={handleOpen} />
					))}
				</Timeline>
			)}
			{activeGroup && lightbox && (
				<Lightbox
					group={activeGroup}
					startIndex={lightbox.idx}
					open={true}
					onClose={() => setLightbox(null)}
				/>
			)}
		</Container>
	)
}
