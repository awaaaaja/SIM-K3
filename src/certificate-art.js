import templateUrl from './assets/certificate-template.jpg'
import { formatDate, formatLongDate } from './lib.js'
import { imagePdf } from './pdf.js'

// Sertifikat dirender pada resolusi asli master template (1792 x 2400 px).
const WIDTH = 1792
const HEIGHT = 2400
const FONT = '"Times New Roman", Times, Georgia, serif'
const INK = '#101010'

// Koordinat tetap mengikuti master "Sertifikat Template.jpg". Area nilai berada
// di dalam bingkai; teks panjang diperkecil lalu dipotong dengan elipsis.
const LAYOUT = {
  // Area placeholder bawaan template yang harus dibersihkan sebelum menulis
  // data dinamis. Nilainya diambil dari piksel sekitar agar watermark tetap halus.
  masks: [
    { x: 776, y: 882, width: 406, height: 42 },   // [ ......... ] nomor
    { x: 760, y: 1015, width: 864, height: 40 },  // [NAMA PESERTA]
    { x: 760, y: 1072, width: 864, height: 37 },  // [TEMPAT, TANGGAL LAHIR]
    { x: 760, y: 1124, width: 864, height: 35 },  // [NAMA PERUSAHAAN]
    { x: 528, y: 1460, width: 766, height: 39 },  // jadwal pelatihan (Indonesia)
    { x: 660, y: 1498, width: 498, height: 37 },  // jadwal pelatihan (Inggris)
    { x: 980, y: 1888, width: 430, height: 40 },  // Jakarta, tanggal terbit
  ],
  // Kurung tutup nama perusahaan menumpuk di atas garis bingkai ganda. Salin
  // ulang strip dari baris bersih di atasnya agar bingkai tetap utuh.
  clones: [
    { x: 1633, y: 1126, width: 20, height: 34, sourceY: 1124 },
  ],
  fields: [
    { key: 'number', x: 828, baseline: 912, size: 32, maxWidth: 785, weight: 600 },
    { key: 'name', x: 780, baseline: 1044, size: 34, maxWidth: 832, weight: 600 },
    { key: 'birth', x: 780, baseline: 1099, size: 34, maxWidth: 832, weight: 400 },
    { key: 'company', x: 780, baseline: 1150, size: 33, maxWidth: 832, weight: 400 },
    { key: 'trainingId', x: 910, baseline: 1494, size: 31, maxWidth: 752, align: 'center', weight: 600 },
    { key: 'trainingEn', x: 910, baseline: 1531, size: 27, maxWidth: 480, align: 'center', weight: 600, italic: true },
    { key: 'issued', x: 1188, baseline: 1919, size: 33, maxWidth: 400, align: 'center', weight: 400 },
  ],
}

let templatePromise

function loadTemplate() {
  if (!templatePromise) {
    templatePromise = fetch(templateUrl)
      .then((response) => {
        if (!response.ok) throw new Error('Master template sertifikat tidak dapat dimuat.')
        return response.blob()
      })
      .then((blob) => createImageBitmap(blob))
      .catch((error) => { templatePromise = null; throw error })
  }
  return templatePromise
}

// Hapus teks placeholder dengan mengganti piksel gelap memakai interpolasi
// warna latar atas-bawah. Fill putih biasa akan memotong watermark template.
function erasePlaceholders(ctx) {
  const image = ctx.getImageData(0, 0, WIDTH, HEIGHT)
  const { data } = image
  const at = (x, y) => (y * WIDTH + x) * 4
  const lum = (index) => (data[index] + data[index + 1] + data[index + 2]) / 3

  for (const mask of LAYOUT.masks) {
    const x0 = Math.max(0, mask.x), x1 = Math.min(WIDTH, mask.x + mask.width)
    const y0 = Math.max(0, mask.y), y1 = Math.min(HEIGHT, mask.y + mask.height)
    for (let x = x0; x < x1; x += 1) {
      // Cari warna latar terdekat di atas dan di bawah area teks.
      let top = null, bottom = null
      for (let y = y0 - 1; y >= Math.max(0, y0 - 20); y -= 1) {
        const index = at(x, y)
        if (lum(index) > 200) { top = [data[index], data[index + 1], data[index + 2]]; break }
      }
      for (let y = y1; y < Math.min(HEIGHT, y1 + 20); y += 1) {
        const index = at(x, y)
        if (lum(index) > 200) { bottom = [data[index], data[index + 1], data[index + 2]]; break }
      }
      if (!top && !bottom) continue
      const above = top ?? bottom, below = bottom ?? top
      for (let y = y0; y < y1; y += 1) {
        const index = at(x, y)
        if (lum(index) >= 252) continue
        const ratio = (y - y0) / Math.max(1, y1 - y0 - 1)
        data[index] = Math.round(above[0] + (below[0] - above[0]) * ratio)
        data[index + 1] = Math.round(above[1] + (below[1] - above[1]) * ratio)
        data[index + 2] = Math.round(above[2] + (below[2] - above[2]) * ratio)
        data[index + 3] = 255
      }
    }
  }

  for (const clone of LAYOUT.clones) {
    for (let x = clone.x; x < Math.min(WIDTH, clone.x + clone.width); x += 1) {
      const from = at(x, clone.sourceY)
      const color = [data[from], data[from + 1], data[from + 2]]
      for (let y = clone.y; y < Math.min(HEIGHT, clone.y + clone.height); y += 1) {
        const index = at(x, y)
        data[index] = color[0]
        data[index + 1] = color[1]
        data[index + 2] = color[2]
        data[index + 3] = 255
      }
    }
  }
  ctx.putImageData(image, 0, 0)
}

// Kecilkan font sampai muat, lalu potong dengan elipsis bila masih terlalu panjang.
function fitText(ctx, text, { size, maxWidth, weight = 400, italic = false, minSize = 13 }) {
  const raw = String(text ?? '').trim()
  const value = raw || '—'
  const style = (pixels) => `${italic ? 'italic ' : ''}${weight} ${pixels}px ${FONT}`
  ctx.font = style(size)
  if (ctx.measureText(value).width <= maxWidth) return value
  let current = size
  while (current > minSize) {
    current -= 1
    ctx.font = style(current)
    if (ctx.measureText(value).width <= maxWidth) return value
  }
  const characters = Array.from(value)
  while (characters.length && ctx.measureText(`${characters.join('')}…`).width > maxWidth) characters.pop()
  return `${characters.join('').trimEnd()}…`
}

const rangeId = (start, end) => start && end ? `${start} s.d. ${end}` : start || end || '……'
const rangeEn = (start, end) => start && end ? `${start} - ${end}` : start || end || '…'

function certificateValues(person, certificate) {
  const value = certificate ?? {}
  const birth = [person.birthPlace, formatLongDate(person.birthDate)].filter(Boolean).join(', ')
  const start = value.trainingStart ? formatDate(value.trainingStart) : ''
  const end = value.trainingEnd ? formatDate(value.trainingEnd) : ''
  return {
    number: value.number || '—',
    name: person.name || '—',
    birth: birth || '—',
    company: person.companyName || '—',
    trainingId: `Di Kabupaten Bogor pada tanggal ${rangeId(start, end)}`,
    trainingEn: `In Kabupaten Bogor on ${rangeEn(start, end)}`,
    issued: value.issueDate ? `Jakarta, ${formatLongDate(value.issueDate)}` : 'Jakarta, …',
  }
}

export async function renderCertificate(person, certificate, signal) {
  const background = await loadTemplate()
  if (signal?.aborted) throw new DOMException('Pembuatan sertifikat dibatalkan.', 'AbortError')

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(background, 0, 0, WIDTH, HEIGHT)

  erasePlaceholders(ctx)

  const values = certificateValues(person, certificate)
  const metrics = []
  for (const field of LAYOUT.fields) {
    const text = fitText(ctx, values[field.key], field)
    ctx.fillStyle = INK
    ctx.textAlign = field.align ?? 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(text, field.x, field.baseline)
    metrics.push({
      key: field.key, text, maxWidth: field.maxWidth,
      width: Math.round(ctx.measureText(text).width),
      size: Number((ctx.font.match(/(\d+(?:\.\d+)?)px/) ?? [])[1]),
    })
  }
  // Dipakai uji tata letak panjang di browser; tidak ikut tersimpan.
  canvas.certificateMetrics = metrics
  return canvas
}

// Halaman mengikuti rasio master template, dengan lebar A4 (595,28 pt).
export function certificatePdf(canvas) {
  const widthPt = 595.28
  const heightPt = widthPt * canvas.height / canvas.width
  return imagePdf(canvas, { widthPt, heightPt, quality: 0.95 })
}
