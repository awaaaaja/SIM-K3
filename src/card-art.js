import QRCode from 'qrcode'
import templateUrl from './assets/card-template.jpg'
import { formatDate } from './lib.js'

// Kartu dirender pada resolusi asli master template (2528 x 1692 px).
const CARD_WIDTH = 2528
const CARD_HEIGHT = 1692
const FONT = 'Arial, "Helvetica Neue", Helvetica, sans-serif'
const INK = '#0a0a0a'

// Koordinat seluruh elemen dinamis mengikuti master template.
// Nilai baseline memakai textBaseline "alphabetic" agar sejajar dengan teks statis.
const LAYOUT = {
  fields: [
    { key: 'registration', x: 513, baseline: 570, size: 64, maxWidth: 1080 },
    { key: 'name', x: 283, baseline: 721, size: 64, maxWidth: 1590 },
    { key: 'birth', x: 283, baseline: 805, size: 64, maxWidth: 1590 },
    { key: 'companyName', x: 283, baseline: 885, size: 64, maxWidth: 1590 },
    { key: 'expiry', x: 283, baseline: 968, size: 64, maxWidth: 1590 },
    { key: 'bloodType', x: 2273, baseline: 570, size: 64, maxWidth: 120, align: 'left' },
  ],
  // Area teks placeholder pada template ditutup dengan latar putih sebelum ditulis ulang.
  masks: [
    { x: 495, y: 505, width: 1140, height: 82 },
    { x: 2260, y: 505, width: 150, height: 82 },
    { x: 273, y: 658, width: 1630, height: 76 },
    { x: 273, y: 742, width: 1630, height: 76 },
    { x: 273, y: 822, width: 1630, height: 76 },
    { x: 273, y: 905, width: 1630, height: 80 },
    { x: 165, y: 1024, width: 550, height: 514 },
  ],
  qr: { x: 196, y: 1048, size: 480 },
  photo: { x: 775, y: 1033, width: 368, height: 507 },
}

let templatePromise

async function loadTemplate() {
  if (!templatePromise) {
    templatePromise = fetch(templateUrl)
      .then((response) => {
        if (!response.ok) throw new Error('Master template kartu tidak dapat dimuat.')
        return response.blob()
      })
      .then((blob) => createImageBitmap(blob))
      .catch((error) => { templatePromise = null; throw error })
  }
  return templatePromise
}

async function loadPhoto(url, signal) {
  if (!url) return null
  try {
    const response = await fetch(url, { signal })
    if (!response.ok) return null
    return await createImageBitmap(await response.blob())
  } catch (error) {
    if (signal?.aborted) throw error
    return null
  }
}

function fitText(ctx, text, { size, maxWidth, weight = 700 }) {
  const raw = String(text ?? '').trim()
  const value = raw || '—'
  ctx.font = `${weight} ${size}px ${FONT}`
  if (ctx.measureText(value).width <= maxWidth) return value
  let current = size
  while (current > 26) {
    current -= 1
    ctx.font = `${weight} ${current}px ${FONT}`
    if (ctx.measureText(value).width <= maxWidth) return value
  }
  const characters = Array.from(value)
  while (characters.length && ctx.measureText(`${characters.join('')}…`).width > maxWidth) characters.pop()
  return `${characters.join('').trimEnd()}…`
}

function writeField(ctx, value, { x, baseline, size, maxWidth, weight, align = 'left' }) {
  const text = fitText(ctx, value, { size, maxWidth, weight })
  ctx.fillStyle = INK
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, x, baseline)
}

function drawPhoto(ctx, photo) {
  const { x, y, width, height } = LAYOUT.photo
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, width, height)
  ctx.clip()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(x, y, width, height)
  const cover = Math.max(width / photo.width, height / photo.height)
  const imageWidth = photo.width * cover
  const imageHeight = photo.height * cover
  ctx.drawImage(photo, x + (width - imageWidth) / 2, y + (height - imageHeight) / 2, imageWidth, imageHeight)
  ctx.restore()
}

export async function renderCard(person, address, signal) {
  const [background, photo, qr] = await Promise.all([
    loadTemplate(),
    loadPhoto(person.photo?.url, signal),
    QRCode.toCanvas(address, { width: 960, margin: 1, errorCorrectionLevel: 'H', color: { dark: '#000000', light: '#ffffff' } }),
  ])
  if (signal?.aborted) {
    photo?.close?.()
    throw new DOMException('Pembuatan kartu dibatalkan.', 'AbortError')
  }

  try {
    const canvas = document.createElement('canvas')
    canvas.width = CARD_WIDTH
    canvas.height = CARD_HEIGHT
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(background, 0, 0, CARD_WIDTH, CARD_HEIGHT)

    // Tutup placeholder bawaan template sebelum menulis data dinamis.
    ctx.fillStyle = '#ffffff'
    for (const mask of LAYOUT.masks) ctx.fillRect(mask.x, mask.y, mask.width, mask.height)

    const birth = [person.birthPlace, person.birthDate && formatDate(person.birthDate)].filter(Boolean).join(', ')
    const values = {
      registration: person.registration,
      name: person.name,
      birth,
      companyName: person.companyName,
      expiry: formatDate(person.expiryDate),
      bloodType: person.bloodType,
    }

    for (const field of LAYOUT.fields) writeField(ctx, values[field.key], field)

    if (photo) drawPhoto(ctx, photo)

    // QR dinamis menuju halaman verifikasi internal aplikasi.
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(qr, LAYOUT.qr.x, LAYOUT.qr.y, LAYOUT.qr.size, LAYOUT.qr.size)
    ctx.imageSmoothingEnabled = true

    return canvas
  } finally {
    photo?.close?.()
  }
}

export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Gambar kartu tidak dapat dibuat.')), type, quality)
  })
}

export const cardPng = (canvas) => canvasToBlob(canvas, 'image/png')

// PDF satu halaman berisi kartu resolusi tinggi (JPEG 95% di dalam halaman 85,6 mm).
export async function cardPdf(canvas) {
  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.95)
  const jpeg = new Uint8Array(await jpegBlob.arrayBuffer())
  const widthPt = 85.6 * 72 / 25.4
  const heightPt = widthPt * canvas.height / canvas.width
  const content = `q\n${widthPt.toFixed(2)} 0 0 ${heightPt.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`
  const encoder = new TextEncoder()
  const chunks = []
  const offsets = []
  let length = 0

  const push = (part) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(bytes)
    length += bytes.length
  }
  const object = (number, body) => {
    offsets[number] = length
    push(`${number} 0 obj\n`)
    push(body)
    push('\nendobj\n')
  }

  push('%PDF-1.4\n')
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt.toFixed(2)} ${heightPt.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`)
  offsets[4] = length
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`)
  push(jpeg)
  push('\nendstream\nendobj\n')
  object(5, `<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream`)

  const xref = length
  push('xref\n0 6\n0000000000 65535 f \n')
  for (let number = 1; number <= 5; number += 1) {
    push(`${String(offsets[number]).padStart(10, '0')} 00000 n \n`)
  }
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(chunks, { type: 'application/pdf' })
}
