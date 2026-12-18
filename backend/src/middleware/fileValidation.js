import { HttpError } from './httpError.js'

const signatures = [
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: 'image/webp', webp: true },
]

export function detectImageMimeType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null

  const jpeg = signatures[0]
  if (jpeg.bytes.every((byte, index) => buffer[index] === byte)) return 'image/jpeg'

  const png = signatures[1]
  if (png.bytes.every((byte, index) => buffer[index] === byte)) return 'image/png'

  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp'
  }

  return null
}

export function validateMenuFile(file, maxUploadMb) {
  if (!file) throw new HttpError(400, 'A JPG, PNG, or WebP image is required.')

  const detectedMime = detectImageMimeType(file.buffer)
  if (!detectedMime) throw new HttpError(400, 'The uploaded file is not a valid JPG, PNG, or WebP image.')

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
    || file.mimetype !== detectedMime) {
    throw new HttpError(400, 'File type does not match the uploaded image content.')
  }

  const maxBytes = maxUploadMb * 1024 * 1024
  if (!Number.isFinite(maxBytes) || maxBytes < 1 || file.size > maxBytes) {
    throw new HttpError(413, `The image must be ${maxUploadMb} MB or smaller.`)
  }

  return detectedMime
}
