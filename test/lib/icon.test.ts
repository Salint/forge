import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	bytesToBase64,
	iconToDataUrl,
	MAX_ICON_DIMENSION,
	MAX_ICON_SOURCE_BYTES,
	processIconFile,
} from '../../src/lib/icon'

describe('icon resizing, compression, and binary encoding', () => {
	afterEach(() => {
		vi.restoreAllMocks()
		Object.defineProperty(globalThis, 'createImageBitmap', {
			value: undefined,
			configurable: true,
			writable: true,
		})
	})

	it('encodes binary bytes to base64 and builds data URLs', () => {
		const bytes = new Uint8Array([72, 101, 108, 108, 111])
		expect(bytesToBase64(bytes)).toBe('SGVsbG8=')
		expect(iconToDataUrl({ mimeType: 'image/webp', data: 'SGVsbG8=' })).toBe(
			'data:image/webp;base64,SGVsbG8=',
		)
	})

	it('rejects non-image and oversized files', async () => {
		const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' })
		await expect(processIconFile(textFile)).rejects.toThrow(/valid image file/i)

		const hugeFile = new File(['x'], 'huge.png', { type: 'image/png' })
		Object.defineProperty(hugeFile, 'size', { value: MAX_ICON_SOURCE_BYTES + 1 })
		await expect(processIconFile(hugeFile)).rejects.toThrow(/too large/i)
	})

	it('resizes oversized images, center-crops to square, and compresses to WebP binary base64', async () => {
		const closeMock = vi.fn()
		Object.defineProperty(globalThis, 'createImageBitmap', {
			value: vi.fn(async () => ({
				width: 400,
				height: 200,
				close: closeMock,
			})),
			configurable: true,
			writable: true,
		})

		const drawImage = vi.fn()
		const toBlob = vi.fn((callback: BlobCallback, type?: string) => {
			callback(new Blob([new Uint8Array([1, 2, 3, 4])], { type: type ?? 'image/webp' }))
		})
		const canvasStub = {
			width: 0,
			height: 0,
			getContext: vi.fn(() => ({
				imageSmoothingEnabled: false,
				imageSmoothingQuality: 'low',
				drawImage,
			})),
			toBlob,
		}
		vi.spyOn(document, 'createElement').mockReturnValue(
			canvasStub as unknown as HTMLCanvasElement,
		)

		const file = new File([new Uint8Array([9, 9])], 'photo.png', { type: 'image/png' })
		const result = await processIconFile(file)

		expect(canvasStub.width).toBe(MAX_ICON_DIMENSION)
		expect(canvasStub.height).toBe(MAX_ICON_DIMENSION)
		// 400x200 center crop -> sx=100, sy=0, sw=200, sh=200 -> 96x96
		expect(drawImage).toHaveBeenCalledWith(expect.anything(), 100, 0, 200, 200, 0, 0, 96, 96)
		expect(closeMock).toHaveBeenCalledTimes(1)
		expect(result).toEqual({
			mimeType: 'image/webp',
			data: bytesToBase64(new Uint8Array([1, 2, 3, 4])),
		})
	})

	it('falls back to PNG when WebP encoding is unavailable', async () => {
		Object.defineProperty(globalThis, 'createImageBitmap', {
			value: vi.fn(async () => ({
				width: 48,
				height: 48,
				close: vi.fn(),
			})),
			configurable: true,
			writable: true,
		})

		const toBlob = vi.fn((callback: BlobCallback, type?: string) => {
			if (type === 'image/webp') {
				callback(new Blob([new Uint8Array([5])], { type: 'image/png' }))
				return
			}
			callback(new Blob([new Uint8Array([7, 8])], { type: 'image/png' }))
		})
		const canvasStub = {
			width: 0,
			height: 0,
			getContext: vi.fn(() => ({
				imageSmoothingEnabled: false,
				imageSmoothingQuality: 'low',
				drawImage: vi.fn(),
			})),
			toBlob,
		}
		vi.spyOn(document, 'createElement').mockReturnValue(
			canvasStub as unknown as HTMLCanvasElement,
		)

		const file = new File([new Uint8Array([1])], 'small.png', { type: 'image/png' })
		const result = await processIconFile(file)

		// Does not upscale 48x48 to 96x96
		expect(canvasStub.width).toBe(48)
		expect(result).toEqual({
			mimeType: 'image/png',
			data: bytesToBase64(new Uint8Array([7, 8])),
		})
	})
})
