import QRCode from 'qrcode'
import { defaultSettings } from '../shared/schema.js'
import { formatDate, initials } from './lib.js'

const width = 856
const height = 540
const scale = 2
const navy = '#12213d'
const muted = '#465777'
const red = '#b82031'

function write(ctx, text, x, y, { width: maxWidth, size = 22, min = Math.min(16, size), weight = 600, color = navy, align = 'left' }) {
  let value = String(text || '—')
  for (let current = size; current >= min; current -= 1) {
    ctx.font = `${weight} ${current}px "Segoe UI", system-ui, sans-serif`
    if (!maxWidth || ctx.measureText(value).width <= maxWidth) break
  }
  if (maxWidth && ctx.measureText(value).width > maxWidth) {
    const characters = Array.from(value)
    while (characters.length && ctx.measureText(`${characters.join('')}…`).width > maxWidth) characters.pop()
    value = `${characters.join('').trimEnd()}…`
  }
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(value, x, y)
}

function roundedBox(ctx, x, y, w, h, radius, fill) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.fillStyle = fill
  ctx.fill()
}

function drawPortrait(ctx, photo, person) {
  const x = 207, y = 329, w = 120, h = 160
  roundedBox(ctx, x - 2, y - 2, w + 4, h + 4, 8, '#db9da4')
  roundedBox(ctx, x, y, w, h, 6, '#e7ebf2')
  if (!photo) {
    write(ctx, initials(person.name), x + w / 2, y + h / 2, { size: 38, weight: 750, align: 'center' })
    return
  }
  ctx.save()
  ctx.clip()
  const cover = Math.max(w / photo.width, h / photo.height)
  const imageWidth = photo.width * cover, imageHeight = photo.height * cover
  ctx.drawImage(photo, x + (w - imageWidth) / 2, y + (h - imageHeight) / 2, imageWidth, imageHeight)
  ctx.restore()
}

async function loadPhoto(url, signal) {
  if (!url) return null
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Foto personel tidak dapat dimuat.')
  return createImageBitmap(await response.blob())
}

export async function renderCard(person, address, theme = defaultSettings.theme, signal) {
  const qrSize = 162
  const qr = await QRCode.toCanvas(address, { width: qrSize * scale, margin: 4, errorCorrectionLevel: 'M' })
  const photo = await loadPhoto(person.photo?.url, signal)
  if (signal?.aborted) {
    photo?.close()
    throw new DOMException('Pembuatan kartu dibatalkan.', 'AbortError')
  }
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(2, 2, width - 4, height - 4, 24)
  ctx.clip()
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = red
  ctx.fillRect(0, 0, width, 114)
  write(ctx, 'KARTU INTERNAL PERSONEL K3', width / 2, 45, { width: 770, size: 34, weight: 780, color: '#fff', align: 'center' })
  const organization = person.companyName || theme.organization || defaultSettings.theme.organization
  write(ctx, organization, width / 2, 83, { width: 730, size: 20, min: 15, color: '#fff', align: 'center' })

  write(ctx, 'Nomor registrasi', 32, 143, { size: 18, color: muted })
  write(ctx, person.registration, 220, 143, { width: person.bloodType ? 407 : 600, size: 24, weight: 760 })
  if (person.bloodType) write(ctx, `Gol. darah ${person.bloodType}`, 820, 143, { width: 177, size: 17, color: muted, align: 'right' })
  ctx.fillStyle = '#ecd8db'
  ctx.fillRect(32, 167, width - 64, 1)

  const birth = [person.birthPlace, person.birthDate && formatDate(person.birthDate)].filter(Boolean).join(', ')
  const rows = [
    ['Nama lengkap', person.name],
    ...((theme.showBirth ?? defaultSettings.theme.showBirth) && birth ? [['Tempat, tanggal lahir', birth]] : []),
    ['Jenis personel', person.personnelType],
    ['Masa berlaku', formatDate(person.expiryDate)],
  ]
  rows.forEach(([label, value], index) => {
    const y = 196 + index * 34
    write(ctx, label, 32, y, { width: 181, size: 18, color: muted })
    write(ctx, value, 220, y, { width: 600, size: 23, weight: 710 })
  })

  ctx.imageSmoothingEnabled = false
  ctx.drawImage(qr, 29, 326, qrSize, qrSize)
  ctx.imageSmoothingEnabled = true
  write(ctx, 'Pindai QR profil', 110, 507, { size: 16, align: 'center' })
  try { drawPortrait(ctx, photo, person) } finally { photo?.close() }

  const qualification = [['Klasifikasi', person.classification], ['Jenis alat', person.equipmentType], ['Kelas', person.grade]]
  qualification.forEach(([label, value], index) => {
    const y = 344 + index * 54
    write(ctx, label, 366, y, { size: 16, color: muted })
    write(ctx, value, 366, y + 22, { width: 452, size: 22, weight: 700 })
  })

  ctx.restore()
  ctx.beginPath()
  ctx.roundRect(2, 2, width - 4, height - 4, 24)
  ctx.lineWidth = 4
  ctx.strokeStyle = red
  ctx.stroke()

  return canvas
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
