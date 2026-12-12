import QRCode from 'qrcode'
import templateUrl from './assets/card-template.jpg'
import { imagePdf } from './pdf.js'
import { formatDate } from './lib.js'

// Kartu dirender pada resolusi asli master template (2496 x 1664 px).
const CARD_WIDTH = 2496
const CARD_HEIGHT = 1664
const FONT = 'Arial, "Helvetica Neue", Helvetica, sans-serif'
const INK = '#0a0a0a'

// Koordinat seluruh elemen dinamis mengikuti master "template kartu-2.jpg".
// Nilai baseline memakai textBaseline "alphabetic" agar sejajar dengan teks statis.
const LAYOUT = {
  fields: [
    { key: 'registration', x: 507, baseline: 561, size: 64, maxWidth: 1330 },
    { key: 'name', x: 281, baseline: 710, size: 64, maxWidth: 2050 },
    { key: 'birth', x: 281, baseline: 792, size: 64, maxWidth: 2050 },
    { key: 'companyName', x: 281, baseline: 871, size: 64, maxWidth: 2050 },
    { key: 'expiry', x: 281, baseline: 952, size: 64, maxWidth: 2050 },
    { key: 'bloodType', x: 2288, baseline: 561, size: 64, maxWidth: 88, align: 'center' },
  ],
  // Area QR bawaan template ditutup lalu diganti QR dinamis. Pas foto digambar
  // setelah latar sehingga menutup area placeholder tanpa menimpa bingkai foto.
  qrMask: { x: 160, y: 1005, width: 550, height: 540 },
  qr: { x: 167, y: 1010, size: 530 },
  // Bingkai foto statis dipersempit menjadi 760..1094 agar pas foto punya jarak
  // yang jelas dari stempel (mulai x≈1160) pada semua ukuran tampilan.
  photo: { x: 760, y: 1008, width: 335, height: 510 },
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

// Kecilkan font sampai muat, lalu potong dengan elipsis bila masih terlalu panjang.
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
    QRCode.toCanvas(address, { width: 1060, margin: 2, errorCorrectionLevel: 'H', color: { dark: '#000000', light: '#ffffff' } }),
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

    // Ganti area QR bawaan template dengan QR dinamis menuju halaman verifikasi.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(LAYOUT.qrMask.x, LAYOUT.qrMask.y, LAYOUT.qrMask.width, LAYOUT.qrMask.height)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(qr, LAYOUT.qr.x, LAYOUT.qr.y, LAYOUT.qr.size, LAYOUT.qr.size)
    ctx.imageSmoothingEnabled = true

    if (photo) drawPhoto(ctx, photo)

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
export function cardPdf(canvas) {
  const widthPt = 85.6 * 72 / 25.4
  const heightPt = widthPt * canvas.height / canvas.width
  return imagePdf(canvas, { widthPt, heightPt, quality: 0.95 })
}
