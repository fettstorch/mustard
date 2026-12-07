const SIZE_TITLE_PREFIX = 'mustard:image-width='
const MIN_IMAGE_WIDTH = 48
export const MAX_IMAGE_WIDTH = 2_000

/**
 * Store image width in the existing Markdown image title slot. Old clients
 * still render a valid image (with an admittedly technical tooltip), while new
 * clients restore the width without a database or DTO change.
 */
export function parseImageWidth(title: unknown): number | undefined {
  if (typeof title !== 'string' || !title.startsWith(SIZE_TITLE_PREFIX)) return undefined

  const width = Number(title.slice(SIZE_TITLE_PREFIX.length))
  if (!Number.isInteger(width) || width < MIN_IMAGE_WIDTH || width > MAX_IMAGE_WIDTH) {
    return undefined
  }
  return width
}

export function serializeImageWidth(width: unknown): string | undefined {
  if (typeof width !== 'number' || !Number.isFinite(width)) return undefined
  const rounded = Math.round(width)
  if (rounded < MIN_IMAGE_WIDTH || rounded > MAX_IMAGE_WIDTH) return undefined
  return `${SIZE_TITLE_PREFIX}${rounded}`
}
