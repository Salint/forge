import type { EmbeddedIcon, IconMimeType } from '../types/workspace'

export const MAX_ICON_DIMENSION = 96
export const MAX_ICON_SOURCE_BYTES = 10 * 1024 * 1024
export const ICON_WEBP_QUALITY = 0.8

const IMAGE_EXTENSION_RE = /\.(png|jpe?g|webp|gif|svg|avif|bmp|ico)$/i

export function bytesToBase64(bytes: Uint8Array): string {
	const chunkSize = 0x8000
	let binary = ''
	for (let i = 0; i < bytes.length; i += chunkSize) {
		const slice = bytes.subarray(i, i + chunkSize)
		binary += String.fromCharCode(...slice)
	}
	return btoa(binary)
}

export function iconToDataUrl(icon: EmbeddedIcon): string {
	return `data:${icon.mimeType};base64,${icon.data}`
}

interface DecodedSource {
	width: number
	height: number
	draw: (ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number) => void
	cleanup: () => void
}

async function decodeImageFile(file: File): Promise<DecodedSource> {
	const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
	if (!isSvg && typeof createImageBitmap === 'function') {
		try {
			const bitmap = await createImageBitmap(file)
			return {
				width: bitmap.width,
				height: bitmap.height,
				draw: (ctx, sx, sy, sw, sh, dw, dh) =>
					ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, dw, dh),
				cleanup: () => bitmap.close(),
			}
		} catch {
			// Fall back to HTMLImageElement decoding below.
		}
	}

	const url = URL.createObjectURL(file)
	const img = await new Promise<HTMLImageElement>((resolve, reject) => {
		const image = new Image()
		image.onload = () => resolve(image)
		image.onerror = () => reject(new Error('Could not decode image file.'))
		image.src = url
	}).catch((err) => {
		URL.revokeObjectURL(url)
		throw err
	})

	return {
		width: img.naturalWidth || img.width || MAX_ICON_DIMENSION,
		height: img.naturalHeight || img.height || MAX_ICON_DIMENSION,
		draw: (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh),
		cleanup: () => URL.revokeObjectURL(url),
	}
}

function encodeCanvasBlob(
	canvas: HTMLCanvasElement,
	mimeType: IconMimeType,
	quality?: number,
): Promise<Blob | null> {
	return new Promise((resolve) => {
		canvas.toBlob((blob) => resolve(blob), mimeType, quality)
	})
}

export async function processIconFile(file: File): Promise<EmbeddedIcon> {
	const looksLikeImage = file.type.startsWith('image/') || IMAGE_EXTENSION_RE.test(file.name)
	if (!looksLikeImage) {
		throw new Error('Please choose a valid image file (PNG, JPEG, WebP, GIF, or SVG).')
	}

	if (file.size > MAX_ICON_SOURCE_BYTES) {
		throw new Error('Image file is too large (maximum 10 MB before compression).')
	}

	const source = await decodeImageFile(file)
	try {
		if (source.width <= 0 || source.height <= 0) {
			throw new Error('Image has invalid dimensions.')
		}

		const cropSize = Math.min(source.width, source.height)
		const sx = (source.width - cropSize) / 2
		const sy = (source.height - cropSize) / 2
		const targetSize = Math.min(MAX_ICON_DIMENSION, cropSize)

		const canvas = document.createElement('canvas')
		canvas.width = targetSize
		canvas.height = targetSize

		const ctx = canvas.getContext('2d')
		if (!ctx) {
			throw new Error('Canvas 2D context is unavailable.')
		}

		ctx.imageSmoothingEnabled = true
		ctx.imageSmoothingQuality = 'high'
		source.draw(ctx, sx, sy, cropSize, cropSize, targetSize, targetSize)

		let blob = await encodeCanvasBlob(canvas, 'image/webp', ICON_WEBP_QUALITY)
		let mimeType: IconMimeType = 'image/webp'

		if (!blob || blob.type !== 'image/webp') {
			blob = await encodeCanvasBlob(canvas, 'image/png')
			mimeType = 'image/png'
		}

		if (!blob) {
			throw new Error('Failed to compress image icon.')
		}

		const bytes = new Uint8Array(await blob.arrayBuffer())
		return {
			mimeType,
			data: bytesToBase64(bytes),
		}
	} finally {
		source.cleanup()
	}
}
