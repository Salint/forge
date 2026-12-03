import { describe, expect, it } from 'vitest'
import { getChecklistProgress, toggleMarkdownTaskAtLine } from '../../src/lib/markdown'

describe('markdown task helpers', () => {
	it('toggles task checkboxes at a given 1-based line number', () => {
		const source = [
			'# Tasks',
			'- [ ] First item',
			'  * [x] Nested done',
			'1. [X] Ordered uppercase done',
			'- Plain bullet',
		].join('\n')

		const step1 = toggleMarkdownTaskAtLine(source, 2)
		expect(step1.split('\n')[1]).toBe('- [x] First item')

		const step2 = toggleMarkdownTaskAtLine(step1, 3)
		expect(step2.split('\n')[2]).toBe('  * [ ] Nested done')

		const step3 = toggleMarkdownTaskAtLine(step2, 4)
		expect(step3.split('\n')[3]).toBe('1. [ ] Ordered uppercase done')

		// Non-task or out-of-range lines remain untouched
		expect(toggleMarkdownTaskAtLine(step3, 1)).toBe(step3)
		expect(toggleMarkdownTaskAtLine(step3, 5)).toBe(step3)
		expect(toggleMarkdownTaskAtLine(step3, 99)).toBe(step3)
	})

	it('counts checklist progress and returns null when none exist', () => {
		expect(getChecklistProgress('Plain text\n- bullet')).toBeNull()

		const md = [
			'- [x] One',
			'- [ ] Two',
			'  + [X] Three',
			'1. [ ] Four',
		].join('\n')
		expect(getChecklistProgress(md)).toEqual({ done: 2, total: 4 })
	})
})
