import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ServerUser } from '../auth/auth.server'
import type { CachedMedia, MediaCacheStore } from '../cache/media-cache'

import { createMediaCache } from '../cache/media-cache'
import {
	handleVideoStreamRequest,
	type FetchBytes,
	type ResolveDownloadUrl,
	type ResolveStreamUrl,
} from './video-stream.server'

const VALID_UUID = '11111111-2222-4333-8444-555555555555'

const adminUser: ServerUser = {
	email: 'me@example.test',
	isAdmin: true,
} as unknown as ServerUser

function makeMediaStore(entries: Record<string, CachedMedia> = {}): MediaCacheStore {
	const data = new Map(Object.entries(entries))
	return {
		get: vi.fn<MediaCacheStore['get']>(async (uuid) => data.get(uuid)),
		set: vi.fn<MediaCacheStore['set']>(async (uuid, value) => {
			data.set(uuid, value)
		}),
		delete: vi.fn<MediaCacheStore['delete']>(async (uuid) => {
			data.delete(uuid)
		}),
		list: vi.fn<MediaCacheStore['list']>(async () => Array.from(data.keys())),
	}
}

const videoMeta: CachedMedia = {
	fileid: 300,
	hash: 'h-c',
	code: 'CODE-C',
	linkid: 3000,
	kind: 'video',
	contenttype: 'video/quicktime',
	name: 'IMG_1201.mov',
	captureDate: '2018-04-27T10:00:00.000Z',
	width: 1920,
	height: 1080,
	location: null,
	place: null,
}

const imageMeta: CachedMedia = {
	...videoMeta,
	kind: 'image',
	contenttype: 'image/jpeg',
	name: 'a.jpg',
}

let resolveStreamUrl: ReturnType<typeof vi.fn<ResolveStreamUrl>>
let resolveDownloadUrl: ReturnType<typeof vi.fn<ResolveDownloadUrl>>
let fetchBytes: ReturnType<typeof vi.fn<FetchBytes>>

beforeEach(() => {
	resolveStreamUrl = vi.fn<ResolveStreamUrl>(async (code) => `https://cdn.test/stream?code=${code}`)
	resolveDownloadUrl = vi.fn<ResolveDownloadUrl>(
		async (code) => `https://cdn.test/download?code=${code}`,
	)
	fetchBytes = vi.fn<FetchBytes>(
		async () =>
			new Response(new Uint8Array([1, 2, 3, 4]), {
				status: 200,
				headers: { 'content-length': '4', 'content-type': 'application/octet-stream' },
			}),
	)
})

afterEach(() => {
	vi.clearAllMocks()
})

function makeRequest(headers: Record<string, string> = {}, search: string = ''): Request {
	return new Request('https://app.test/api/video/' + VALID_UUID + search, { headers })
}

describe('handleVideoStreamRequest', () => {
	it('returns 401 when the user is not signed in', async () => {
		const res = await handleVideoStreamRequest(makeRequest(), VALID_UUID, {
			loadServerUser: async () => null,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(401)
		expect(resolveStreamUrl).not.toHaveBeenCalled()
		expect(resolveDownloadUrl).not.toHaveBeenCalled()
		expect(fetchBytes).not.toHaveBeenCalled()
	})

	it('returns 400 for a malformed uuid', async () => {
		const res = await handleVideoStreamRequest(makeRequest(), 'not-a-uuid', {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore()),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(400)
		expect(resolveStreamUrl).not.toHaveBeenCalled()
	})

	it('returns 404 when the cache has no entry for the uuid', async () => {
		const res = await handleVideoStreamRequest(makeRequest(), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore()),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(404)
		expect(resolveStreamUrl).not.toHaveBeenCalled()
	})

	it('returns 400 when the uuid points at an image, not a video', async () => {
		const res = await handleVideoStreamRequest(makeRequest(), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: imageMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(400)
		expect(resolveStreamUrl).not.toHaveBeenCalled()
	})

	it('streams bytes from the resolved upstream and stamps Content-Type: video/mp4', async () => {
		const res = await handleVideoStreamRequest(makeRequest(), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(200)
		// Source MIME is video/quicktime but the response advertises video/mp4 to
		// match what getpubvideolinks H.264 variants actually deliver.
		expect(res.headers.get('content-type')).toBe('video/mp4')
		expect(res.headers.get('content-length')).toBe('4')
		expect(res.headers.get('accept-ranges')).toBe('bytes')
		expect(resolveStreamUrl).toHaveBeenCalledWith('CODE-C')
		expect(resolveDownloadUrl).not.toHaveBeenCalled()
		expect(fetchBytes).toHaveBeenCalledWith('https://cdn.test/stream?code=CODE-C', null)
		const buffer = await res.arrayBuffer()
		expect(new Uint8Array(buffer)).toEqual(new Uint8Array([1, 2, 3, 4]))
	})

	it('forwards the browser Range header to the upstream and propagates 206 + content-range', async () => {
		fetchBytes = vi.fn<FetchBytes>(
			async () =>
				new Response(new Uint8Array([5, 6]), {
					status: 206,
					headers: {
						'content-length': '2',
						'content-range': 'bytes 0-1/100',
					},
				}),
		)

		const res = await handleVideoStreamRequest(makeRequest({ range: 'bytes=0-1' }), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(206)
		expect(res.headers.get('content-range')).toBe('bytes 0-1/100')
		expect(fetchBytes).toHaveBeenCalledWith('https://cdn.test/stream?code=CODE-C', 'bytes=0-1')
	})

	// Chrome on Android requires a 206 to its opening `Range: bytes=0-` probe; a
	// 200 leaves it spinning forever with no error. When pCloud ignores the Range
	// and answers 200, the proxy must synthesize the 206 itself.
	it('synthesizes 206 for an open-ended Range when upstream answers 200', async () => {
		// Default fetchBytes returns 200 + content-length 4 + body [1,2,3,4].
		const res = await handleVideoStreamRequest(makeRequest({ range: 'bytes=0-' }), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(206)
		expect(res.headers.get('content-range')).toBe('bytes 0-3/4')
		expect(res.headers.get('content-length')).toBe('4')
		expect(res.headers.get('accept-ranges')).toBe('bytes')
		const buffer = await res.arrayBuffer()
		expect(new Uint8Array(buffer)).toEqual(new Uint8Array([1, 2, 3, 4]))
	})

	it('synthesizes 206 and slices the body for a mid-file Range when upstream answers 200', async () => {
		const res = await handleVideoStreamRequest(makeRequest({ range: 'bytes=2-3' }), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(206)
		expect(res.headers.get('content-range')).toBe('bytes 2-3/4')
		expect(res.headers.get('content-length')).toBe('2')
		const buffer = await res.arrayBuffer()
		expect(new Uint8Array(buffer)).toEqual(new Uint8Array([3, 4]))
	})

	it('synthesizes 206 for a suffix Range (bytes=-N) when upstream answers 200', async () => {
		const res = await handleVideoStreamRequest(makeRequest({ range: 'bytes=-2' }), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(206)
		expect(res.headers.get('content-range')).toBe('bytes 2-3/4')
		expect(res.headers.get('content-length')).toBe('2')
		const buffer = await res.arrayBuffer()
		expect(new Uint8Array(buffer)).toEqual(new Uint8Array([3, 4]))
	})

	it('returns 502 when the stream resolver throws', async () => {
		resolveStreamUrl = vi.fn<ResolveStreamUrl>(async () => {
			throw new Error('getpubvideolinks failed: 410 Gone')
		})

		const res = await handleVideoStreamRequest(makeRequest(), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(502)
		const body = await res.text()
		expect(body).toContain('getpubvideolinks failed')
		expect(fetchBytes).not.toHaveBeenCalled()
	})

	it('returns 502 when the byte fetch throws', async () => {
		fetchBytes = vi.fn<FetchBytes>(async () => {
			throw new Error('upstream socket reset')
		})

		const res = await handleVideoStreamRequest(makeRequest(), VALID_UUID, {
			loadServerUser: async () => adminUser,
			mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
			resolveStreamUrl,
			resolveDownloadUrl,
			fetchBytes,
		})

		expect(res.status).toBe(502)
		const body = await res.text()
		expect(body).toContain('upstream socket reset')
	})

	describe('?download=1', () => {
		it('uses the download resolver, returns 200, stamps video/mp4 + renames to .mp4 + no-store', async () => {
			const res = await handleVideoStreamRequest(makeRequest({}, '?download=1'), VALID_UUID, {
				loadServerUser: async () => adminUser,
				mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
				resolveStreamUrl,
				resolveDownloadUrl,
				fetchBytes,
			})

			expect(res.status).toBe(200)
			// Bytes shipped are pCloud's transcoded H.264 MP4 (see route shell),
			// so the response advertises video/mp4 regardless of source MIME.
			expect(res.headers.get('content-type')).toBe('video/mp4')
			expect(res.headers.get('cache-control')).toBe('private, max-age=0, no-store')
			expect(res.headers.get('accept-ranges')).toBeNull()
			expect(resolveStreamUrl).not.toHaveBeenCalled()
			expect(resolveDownloadUrl).toHaveBeenCalledWith('CODE-C')
			const disposition = res.headers.get('content-disposition')!
			expect(disposition).toContain('attachment')
			// .mov → .mp4 rename: bytes are MP4, filename extension matches.
			expect(disposition).toContain('filename="IMG_1201.mp4"')
			expect(disposition).toContain("filename*=UTF-8''IMG_1201.mp4")
		})

		it('refuses to forward Range headers in download mode (always full file)', async () => {
			await handleVideoStreamRequest(
				makeRequest({ range: 'bytes=0-99' }, '?download=1'),
				VALID_UUID,
				{
					loadServerUser: async () => adminUser,
					mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
					resolveStreamUrl,
					resolveDownloadUrl,
					fetchBytes,
				},
			)

			expect(fetchBytes).toHaveBeenCalledWith('https://cdn.test/download?code=CODE-C', null)
		})

		it('forces status 200 even if upstream returns 206', async () => {
			fetchBytes = vi.fn<FetchBytes>(
				async () =>
					new Response(new Uint8Array([1]), {
						status: 206,
						headers: { 'content-range': 'bytes 0-0/1' },
					}),
			)

			const res = await handleVideoStreamRequest(makeRequest({}, '?download=1'), VALID_UUID, {
				loadServerUser: async () => adminUser,
				mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
				resolveStreamUrl,
				resolveDownloadUrl,
				fetchBytes,
			})

			expect(res.status).toBe(200)
			expect(res.headers.get('content-range')).toBeNull()
		})

		it('UTF-8 filename: ASCII fallback strips non-printables, RFC 5987 encodes the renamed name', async () => {
			const utf8Meta: CachedMedia = { ...videoMeta, name: 'recuérdame año.mp4' }

			const res = await handleVideoStreamRequest(makeRequest({}, '?download=1'), VALID_UUID, {
				loadServerUser: async () => adminUser,
				mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: utf8Meta })),
				resolveStreamUrl,
				resolveDownloadUrl,
				fetchBytes,
			})

			const disposition = res.headers.get('content-disposition')!
			expect(disposition).toMatch(/filename="recurdame ao\.mp4"/)
			expect(disposition).toContain("filename*=UTF-8''" + encodeURIComponent('recuérdame año.mp4'))
		})

		it.each<{ source: string; expected: string }>([
			{ source: 'IMG_1201.mov', expected: 'IMG_1201.mp4' },
			{ source: 'clip.MP4', expected: 'clip.mp4' },
			{ source: 'vacation', expected: 'vacation.mp4' },
			{ source: 'a.b.mov', expected: 'a.b.mp4' },
			{ source: 'already.mp4', expected: 'already.mp4' },
		])('renames $source to $expected in Content-Disposition', async ({ source, expected }) => {
			const meta: CachedMedia = { ...videoMeta, name: source }
			const res = await handleVideoStreamRequest(makeRequest({}, '?download=1'), VALID_UUID, {
				loadServerUser: async () => adminUser,
				mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: meta })),
				resolveStreamUrl,
				resolveDownloadUrl,
				fetchBytes,
			})

			const disposition = res.headers.get('content-disposition')!
			expect(disposition).toContain(`filename="${expected}"`)
			expect(disposition).toContain("filename*=UTF-8''" + encodeURIComponent(expected))
		})

		it('returns 502 when the download resolver throws', async () => {
			resolveDownloadUrl = vi.fn<ResolveDownloadUrl>(async () => {
				throw new Error('getpublinkdownload failed: 410 Gone')
			})

			const res = await handleVideoStreamRequest(makeRequest({}, '?download=1'), VALID_UUID, {
				loadServerUser: async () => adminUser,
				mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
				resolveStreamUrl,
				resolveDownloadUrl,
				fetchBytes,
			})

			expect(res.status).toBe(502)
			const body = await res.text()
			expect(body).toContain('getpublinkdownload failed')
			expect(fetchBytes).not.toHaveBeenCalled()
		})

		it('still 401 unauth and 404 missing in download mode', async () => {
			const unauth = await handleVideoStreamRequest(makeRequest({}, '?download=1'), VALID_UUID, {
				loadServerUser: async () => null,
				mediaCache: createMediaCache(makeMediaStore({ [VALID_UUID]: videoMeta })),
				resolveStreamUrl,
				resolveDownloadUrl,
				fetchBytes,
			})
			expect(unauth.status).toBe(401)

			const missing = await handleVideoStreamRequest(makeRequest({}, '?download=1'), VALID_UUID, {
				loadServerUser: async () => adminUser,
				mediaCache: createMediaCache(makeMediaStore()),
				resolveStreamUrl,
				resolveDownloadUrl,
				fetchBytes,
			})
			expect(missing.status).toBe(404)
		})
	})
})
