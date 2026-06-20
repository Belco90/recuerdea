export function createServerFn(_opts?: unknown) {
	const builder = {
		inputValidator(_validator?: unknown) {
			return builder
		},
		handler<T>(fn: T): T {
			return fn
		},
	}
	return builder
}
