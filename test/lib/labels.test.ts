import { describe, expect, it } from 'vitest'
import { getLabelBadgeClass } from '../../src/lib/labels'

describe('labels utilities', () => {
	it('returns deterministic badge classes normalized by case and whitespace', () => {
		const a = getLabelBadgeClass('Bug')
		const b = getLabelBadgeClass('  bug  ')
		expect(a).toBe(b)
		expect(a).toContain('border-')
		expect(getLabelBadgeClass('')).toBeTruthy()
	})
})
