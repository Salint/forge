import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
	formatDateTimeLabel,
	formatDueDateLabel,
	getDueDateState,
	getOffsetDateValue,
	toLocalDateInputValue,
} from '../../src/lib/dates'

describe('dates utilities', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2026, 11, 3, 14, 30, 0))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('formats local date input values and offsets', () => {
		expect(toLocalDateInputValue(new Date(2026, 11, 3))).toBe('2026-12-03')
		expect(getOffsetDateValue(0)).toBe('2026-12-03')
		expect(getOffsetDateValue(1)).toBe('2026-12-04')
		expect(getOffsetDateValue(-1)).toBe('2026-12-02')
	})

	it('detects overdue, today, and upcoming states', () => {
		expect(getDueDateState('2026-12-02')).toBe('overdue')
		expect(getDueDateState('2026-12-03')).toBe('today')
		expect(getDueDateState('2026-12-04')).toBe('upcoming')
	})

	it('formats due date labels and falls back on malformed dates', () => {
		expect(formatDueDateLabel('2026-12-03')).toMatch(/^Today \(/)
		expect(formatDueDateLabel('2026-12-10')).toContain('10')
		expect(formatDueDateLabel('bad-date')).toBe('bad-date')
	})

	it('formats ISO datetime labels', () => {
		const label = formatDateTimeLabel('2026-12-03T12:00:00.000Z')
		expect(label).toContain('2026')
	})
})
