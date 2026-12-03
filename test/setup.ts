import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
	cleanup()
})

if (typeof HTMLDialogElement !== 'undefined') {
	if (!HTMLDialogElement.prototype.showModal) {
		HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
			this.setAttribute('open', '')
		}
	}

	if (!HTMLDialogElement.prototype.close) {
		HTMLDialogElement.prototype.close = function close(
			this: HTMLDialogElement,
			returnValue?: string,
		) {
			if (!this.hasAttribute('open')) {
				return
			}
			this.removeAttribute('open')
			if (returnValue !== undefined) {
				this.returnValue = returnValue
			}
			this.dispatchEvent(new Event('close'))
		}
	}
}

if (typeof URL.createObjectURL !== 'function') {
	URL.createObjectURL = vi.fn(() => 'blob:mock-url')
}

if (typeof URL.revokeObjectURL !== 'function') {
	URL.revokeObjectURL = vi.fn()
}
