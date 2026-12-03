import { describe, expect, it } from 'vitest'
import { TICKET_IMPORTANCE_LEVELS } from '../../src/types/workspace'
import { IMPORTANCE_META } from '../../src/lib/importance'

describe('importance metadata', () => {
	it('defines complete metadata for every importance level', () => {
		for (const level of TICKET_IMPORTANCE_LEVELS) {
			const meta = IMPORTANCE_META[level]
			expect(meta).toBeDefined()
			expect(meta.value).toBe(level)
			expect(meta.label.length).toBeGreaterThan(0)
			expect(meta.dotClass).toBeTruthy()
			expect(meta.badgeClass).toBeTruthy()
			expect(meta.activeButtonClass).toBeTruthy()
		}
	})
})
