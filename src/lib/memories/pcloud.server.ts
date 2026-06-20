import type { CachedMedia } from '../cache/media-cache'
import type { SpainWeek } from '../utils/spain-today'

import { createCollectionCache } from '../cache/collection-cache'
import { getCollectionCacheStore } from '../cache/collection-cache.server'
import { createMediaCache } from '../cache/media-cache'
import { getMediaCacheStore } from '../cache/media-cache.server'
import { buildThumbUrl } from './pcloud-urls.server'

export type MemoryItem =
	| {
			kind: 'image'
			uuid: string
			name: string
			captureDate: string
			width: number | null
			height: number | null
			place: string | null
			thumbUrl: string
			lightboxUrl: string
	  }
	| {
			kind: 'video'
			uuid: string
			contenttype: string
			name: string
			captureDate: string
			width: number | null
			height: number | null
			place: string | null
			thumbUrl: string
			lightboxUrl: string
			mediaUrl: string
	  }

type Match = { uuid: string; meta: CachedMedia; capture: Date }

function tryParseDate(iso: string | null): Date | null {
	if (!iso) return null
	const d = new Date(iso)
	return Number.isNaN(d.getTime()) ? null : d
}

function buildMemoryItem(match: Match): MemoryItem {
	const captureDate = match.capture.toISOString()
	const thumbUrl = buildThumbUrl(match.meta.code, '640x640')
	const lightboxUrl = buildThumbUrl(match.meta.code, '1025x1025')

	if (match.meta.kind === 'video') {
		return {
			kind: 'video',
			uuid: match.uuid,
			contenttype: match.meta.contenttype,
			name: match.meta.name,
			captureDate,
			width: match.meta.width,
			height: match.meta.height,
			place: match.meta.place,
			thumbUrl,
			lightboxUrl,
			// Auth-gated proxy: pCloud's signed CDN URLs (`getpubvideolinks`,
			// `getpublinkdownload`) are IP-bound — direct browser fetches get a
			// 410 "another IP address". The proxy resolves upstream server-side
			// and pipes bytes back. See video-stream.server.ts.
			mediaUrl: `/api/video/${match.uuid}`,
		}
	}
	return {
		kind: 'image',
		uuid: match.uuid,
		name: match.meta.name,
		captureDate,
		width: match.meta.width,
		height: match.meta.height,
		place: match.meta.place,
		thumbUrl,
		lightboxUrl,
	}
}

export async function fetchTodayMemories(today: {
	month: number
	day: number
}): Promise<MemoryItem[]> {
	const collectionCache = createCollectionCache(getCollectionCacheStore())
	const mediaCache = createMediaCache(getMediaCacheStore())

	// `collection/v1` is the single source of truth. `undefined` is a boot
	// state (admin hasn't curated yet) — warn so it surfaces in logs.
	// `{ uuids: [] }` is a deliberate empty curation — render empty silently.
	const collectionSnap = await collectionCache.lookup()
	const uuids = collectionSnap?.uuids
	if (!uuids) {
		// eslint-disable-next-line no-console
		console.warn('[pcloud] collection blob missing — admin has not curated yet')
		return []
	}

	return matchAndBuild(uuids, mediaCache, today)
}

export type WeekMemoriesDay = {
	year: number
	month: number
	day: number
	memories: MemoryItem[]
}

export type WeekMemories = {
	days: WeekMemoriesDay[]
	todayIndex: number
}

// Fetch the whole week's memories in one pass: look up each curated uuid once
// and drop it into whichever week-day its capture month/day matches (same
// year-agnostic, UTC-based rule as `matchAndBuild`). Bucketing happens here,
// server-side, because the match uses UTC date components — the browser's local
// timezone would assign items to different days.
export async function fetchWeekMemories(week: SpainWeek): Promise<WeekMemories> {
	const collectionCache = createCollectionCache(getCollectionCacheStore())
	const mediaCache = createMediaCache(getMediaCacheStore())

	const emptyDays = (): WeekMemoriesDay[] =>
		week.days.map((d) => ({ year: d.year, month: d.month, day: d.day, memories: [] }))

	const collectionSnap = await collectionCache.lookup()
	const uuids = collectionSnap?.uuids
	if (!uuids) {
		// eslint-disable-next-line no-console
		console.warn('[pcloud] collection blob missing — admin has not curated yet')
		return { days: emptyDays(), todayIndex: week.todayIndex }
	}

	const lookups = await Promise.all(
		uuids.map(async (uuid): Promise<Match | null> => {
			const meta = await mediaCache.lookup(uuid)
			if (!meta) return null
			const capture = tryParseDate(meta.captureDate)
			if (!capture) return null
			return { uuid, meta, capture }
		}),
	)

	const indexByMonthDay = new Map<string, number>()
	week.days.forEach((d, i) => indexByMonthDay.set(`${d.month}-${d.day}`, i))

	const buckets: Match[][] = week.days.map(() => [])
	for (const match of lookups) {
		if (!match) continue
		const idx = indexByMonthDay.get(`${match.capture.getMonth() + 1}-${match.capture.getDate()}`)
		if (idx !== undefined) buckets[idx]!.push(match)
	}

	const days = week.days.map((d, i): WeekMemoriesDay => {
		const bucket = buckets[i] ?? []
		// Newest year first; tiebreak by fileid asc — same order as the day fetch.
		bucket.sort(
			(a, b) => b.capture.getFullYear() - a.capture.getFullYear() || a.meta.fileid - b.meta.fileid,
		)
		return { year: d.year, month: d.month, day: d.day, memories: bucket.map(buildMemoryItem) }
	})

	return { days, todayIndex: week.todayIndex }
}

async function matchAndBuild(
	uuids: readonly string[],
	mediaCache: ReturnType<typeof createMediaCache>,
	today: { month: number; day: number },
): Promise<MemoryItem[]> {
	const lookups = await Promise.all(
		uuids.map(async (uuid): Promise<Match | null> => {
			const meta = await mediaCache.lookup(uuid)
			if (!meta) return null
			const capture = tryParseDate(meta.captureDate)
			if (!capture) return null
			const matched = capture.getMonth() + 1 === today.month && capture.getDate() === today.day
			return matched ? { uuid, meta, capture } : null
		}),
	)
	const matches = lookups.filter((m): m is Match => m !== null)

	// Newest year first; tiebreak by fileid asc. Deterministic per (folder, day).
	matches.sort(
		(a, b) => b.capture.getFullYear() - a.capture.getFullYear() || a.meta.fileid - b.meta.fileid,
	)

	return matches.map(buildMemoryItem)
}
