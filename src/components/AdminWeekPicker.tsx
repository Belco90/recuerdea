import type { SourceFileItem, SourceWeekMedia } from '#/lib/admin/source-folder.server'

import { EmptyMedia, FileGrid } from '#/components/AdminMediaGrid'
import { WeekSelector } from '#/components/WeekSelector'
import { SPANISH_WEEKDAYS } from '#/lib/utils/spanish-weekdays'
import { Stack } from '@chakra-ui/react'
import { useState } from 'react'

// "Esta semana" tab body: the shared week selector over the source-tree media
// bucketed by day. Today is selected by default; switching is client state.
// Picks accumulate across days (and the Navegar tab) via the page-level toggle.
export function AdminWeekPicker({
	week,
	picked,
	blocked,
	onToggle,
}: {
	week: SourceWeekMedia
	picked: ReadonlySet<number>
	blocked: ReadonlySet<number>
	onToggle: (item: SourceFileItem) => void
}) {
	const [selectedIndex, setSelectedIndex] = useState(week.todayIndex)

	const day = week.days[selectedIndex]
	if (!day) return null

	return (
		<Stack gap={4}>
			<WeekSelector
				days={week.days}
				selectedIndex={selectedIndex}
				todayIndex={week.todayIndex}
				onSelect={setSelectedIndex}
			/>
			{day.files.length > 0 ? (
				<FileGrid files={day.files} picked={picked} blocked={blocked} onToggle={onToggle} />
			) : (
				<EmptyMedia
					emptyMessage={`No hay fotos ni vídeos de ${SPANISH_WEEKDAYS[selectedIndex]} en todo el archivo.`}
				/>
			)}
		</Stack>
	)
}
