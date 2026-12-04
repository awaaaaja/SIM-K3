import QRCode from 'qrcode'
import { defaultSettings } from '../shared/schema.js'
import { formatDate, initials } from './lib.js'

const width = 856
const height = 540
const scale = 2
const navy = '#12213d'
const muted = '#465777'

function write(ctx, text, x, y, { width: maxWidth, size = 22, min = 16, weight = 600, color = navy, align = 'left' }) {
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

function drawShield(ctx) {
  ctx.save()
  ctx.translate(39, 32)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(23, 0)
  ctx.quadraticCurveTo(32, 7, 45, 10)
  ctx.lineTo(45, 25)
  ctx.quadraticCurveTo(44, 44, 23, 52)
  ctx.quadraticCurveTo(2, 44, 1, 25)
  ctx.lineTo(1, 10)
  ctx.quadraticCurveTo(14, 7, 23, 0)
  ctx.moveTo(15, 26)
  ctx.lineTo(21, 32)
  ctx.lineTo(32, 20)
  ctx.stroke()
  ctx.restore()
}

function drawPortrait(ctx, photo, person) {
  const x = 37, y = 166, w = 155, h = 216
  roundedBox(ctx, x, y, w, h, 14, '#e7ebf2')
  if (!photo) {
    write(ctx, initials(person.name), x + w / 2, y + h / 2, { size: 46, weight: 750, align: 'center' })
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

export async function makeCardImage(person, address, theme = defaultSettings.theme, signal) {
  const qrSize = 184
  const qr = await QRCode.toCanvas(address, { width: qrSize * scale, margin: 4, errorCorrectionLevel: 'M' })
  const photo = await loadPhoto(person.photo?.url, signal)
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.beginPath()
  ctx.roundRect(0, 0, width, height, 21)
  ctx.clip()
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)

  const header = ctx.createLinearGradient(0, 0, width, 142)
  header.addColorStop(0, '#a4132d')
  header.addColorStop(1, '#ce313c')
  ctx.fillStyle = header
  ctx.fillRect(0, 0, width, 122)
  ctx.fillStyle = '#ffffff22'
  ctx.beginPath()
  ctx.moveTo(755, 0)
  ctx.lineTo(856, 0)
  ctx.lineTo(856, 122)
  ctx.lineTo(681, 122)
  ctx.closePath()
  ctx.fill()

  drawShield(ctx)
  write(ctx, 'Kartu Internal Personel K3', 99, 50, { width: 590, size: 32, weight: 760, color: '#fff' })
  write(ctx, theme.organization || defaultSettings.theme.organization, 100, 84, { width: 585, size: 19, min: 14, color: '#fff' })
  try { drawPortrait(ctx, photo, person) } finally { photo?.close() }

  const dataLeft = 221
  write(ctx, person.name, dataLeft, 181, { width: 381, size: 35, min: 20, weight: 760 })
  write(ctx, person.classification || person.personnelType || 'Personel K3', dataLeft, 218, { width: 370, color: muted, size: 18 })
  const details = [['Nomor registrasi', person.registration], ['Kelas', person.grade], ['Masa berlaku', formatDate(person.expiryDate)]]
  details.forEach(([label, value], index) => {
    const y = 269 + index * 57
    write(ctx, label, dataLeft, y, { size: 15, color: muted })
    write(ctx, value, dataLeft, y + 23, { width: 365, size: 22, weight: 700 })
  })

  roundedBox(ctx, 621, 158, 201, 252, 12, '#f1f4f9')
  roundedBox(ctx, 629, 171, qrSize, qrSize, 5, '#fff')
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(qr, 629, 171, qrSize, qrSize)
  write(ctx, 'Pindai QR profil', 721, 382, { size: 17, weight: 700, align: 'center' })

  ctx.fillStyle = '#edf1f8'
  ctx.fillRect(0, 477, width, 63)
  write(ctx, 'SIM-K3', 38, 507, { size: 22, weight: 780 })
  write(ctx, 'Identitas Personel', 818, 507, { size: 17, color: muted, align: 'right' })

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Gambar kartu tidak dapat dibuat.')), 'image/png')
  })
}
