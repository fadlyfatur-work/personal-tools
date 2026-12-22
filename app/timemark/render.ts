export type Settings = {
  date: string; time: string; address: string; id: string; language: string;
  scale: number; x: number; y: number; logoSize: number; logoX: number; logoY: number;
  accent: string; text: string; opacity: number; vertical: boolean; hour12: boolean;
  style: 'panel' | 'strip';
  stripTransparency: number;
}

export function dimensions(photo: HTMLImageElement, rotation: number) {
  return rotation % 180 ? [photo.naturalHeight, photo.naturalWidth] : [photo.naturalWidth, photo.naturalHeight]
}

function clockText(s: Settings) {
  const [hours, minutes] = s.time.split(':')
  const h = Number(hours)
  return s.hour12 ? `${h % 12 || 12}:${minutes || '00'} ${h >= 12 ? 'PM' : 'AM'}` : s.time || '--:--'
}

function dateText(s: Settings) {
  const date = s.date ? new Date(`${s.date}T12:00:00`) : null
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(s.language, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Pilih tanggal'
}

function wrapLines(c: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const char of paragraph) {
      if (line && c.measureText(line + char).width > maxWidth) { lines.push(line.trim()); line = '' }
      line += char
    }
    lines.push(line.trim())
  }
  return lines
}

// Strip style. Solid (0% transparency): a band added below the photo, so nothing covers the subject.
// Any transparency: the band overlays the bottom of the photo instead, so the photo shows through it.
const stripOverlay = (s: Settings) => s.stripTransparency > 0

function stripLayout(c: CanvasRenderingContext2D, width: number, height: number, s: Settings) {
  const measure = (u: number) => {
    const pad = 40 * u
    c.font = `${34 * u}px Arial`
    const lines = wrapLines(c, s.address, width - pad * 2)
    return { u, pad, lines, height: (216 + 44 * lines.length) * u }
  }
  const first = measure(Math.min(width, height) / 1200 * s.scale / 100)
  const limit = height * .6
  return stripOverlay(s) && first.height > limit ? measure(first.u * limit / first.height) : first
}

function drawStrip(c: CanvasRenderingContext2D, s: Settings, width: number, top: number, { u, pad, lines, height }: ReturnType<typeof stripLayout>) {
  c.fillStyle = stripOverlay(s) ? `rgba(21,25,29,${(100 - s.stripTransparency) / 100})` : '#15191d'; c.fillRect(0, top, width, height)
  if (stripOverlay(s)) { c.shadowColor = '#000'; c.shadowBlur = 4 * u }
  const y0 = top + 30 * u
  const time = clockText(s)
  c.font = `${84 * u}px "Arial Narrow", Arial`
  const timeWidth = Math.min(c.measureText(time).width, width * .4)
  c.fillStyle = '#dceacb'; c.fillText(time, pad, y0 + 80 * u, timeWidth)
  const column = pad + timeWidth + 36 * u
  const columnWidth = Math.max(1, width - pad - column)
  c.fillStyle = s.text; c.font = `${38 * u}px Arial`
  c.fillText(dateText(s), column, y0 + 38 * u, columnWidth)
  if (s.id.trim()) {
    c.fillStyle = s.accent; c.font = `700 ${28 * u}px Arial`
    c.fillText(`ID ${s.id}`, column, y0 + 80 * u, columnWidth)
  }
  c.fillStyle = s.text; c.globalAlpha = .85; c.font = `${34 * u}px Arial`
  const firstLine = y0 + 142 * u
  lines.forEach((line, i) => c.fillText(line, pad, firstLine + i * 44 * u, width - pad * 2))
  c.globalAlpha = 1
  const separator = firstLine + (lines.length - 1) * 44 * u + 22 * u
  c.fillStyle = '#343a40'; c.fillRect(pad, separator, width - pad * 2, Math.max(1, u))
  const footer = separator + 36 * u
  c.fillStyle = '#9aa1a6'; c.font = `${24 * u}px Arial`
  c.fillText('Dicap oleh Timemark', pad, footer, (width - pad * 2) * .45)
  c.textAlign = 'right'
  c.fillText('Waktu dan lokasi diisi pengguna', width - pad, footer, (width - pad * 2) * .52)
  c.textAlign = 'left'; c.shadowColor = 'transparent'; c.shadowBlur = 0
}

function drawCode(c: CanvasRenderingContext2D, s: Settings, width: number, height: number, unit: number, margin: number) {
  if (!s.vertical || !s.id) return
  c.save(); c.translate(width - margin / 2, height * .6); c.rotate(-Math.PI / 2)
  c.font = `${unit * 23}px Arial`; c.fillStyle = s.text; c.shadowColor = '#000'; c.shadowBlur = unit * 3
  c.fillText(s.id, 0, 0, height * .5); c.restore()
}

export function draw(canvas: HTMLCanvasElement, photo: HTMLImageElement, logo: HTMLImageElement | null, rotation: number, s: Settings, original = false, maxSize = Infinity) {
  const [width, height] = dimensions(photo, rotation)
  const strip = s.style === 'strip' && !original ? stripLayout(canvas.getContext('2d')!, width, height, s) : null
  const total = height + (strip && !stripOverlay(s) ? strip.height : 0)
  const ratio = Math.min(1, maxSize / Math.max(width, total))
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(total * ratio)
  const c = canvas.getContext('2d')!
  c.scale(ratio, ratio)
  c.fillStyle = '#fff'; c.fillRect(0, 0, width, total)
  c.save(); c.translate(width / 2, height / 2); c.rotate(rotation * Math.PI / 180)
  c.drawImage(photo, -photo.naturalWidth / 2, -photo.naturalHeight / 2); c.restore()
  if (original) return
  const unit = Math.min(width, height) / 1200
  const margin = unit * 28
  if (logo) {
    const side = Math.min(width, height) * s.logoSize / 100
    const fit = side / Math.max(logo.naturalWidth, logo.naturalHeight)
    const lw = logo.naturalWidth * fit, lh = logo.naturalHeight * fit
    c.drawImage(logo, margin + (width - lw - margin * 2) * s.logoX / 100, margin + (height - lh - margin * 2) * s.logoY / 100, lw, lh)
  }
  if (strip) { drawStrip(c, s, width, stripOverlay(s) ? height - strip.height : height, strip); drawCode(c, s, width, height, unit, margin); return }
  const landscape = width > height
  const blockWidth = Math.min(width - margin * 2, (landscape ? width * .72 : width * .88))
  const font = 42
  let u = unit * s.scale / 100
  c.font = `${font * u}px Arial`
  const lines = wrapLines(c, s.address, Math.min(blockWidth, 1060 * u) - 50 * u)
  const blockHeight = 305 + lines.length * 53
  u = Math.min(u, (height * .68) / blockHeight)
  const bw = Math.min(blockWidth, 1060 * u)
  const bh = blockHeight * u
  const x = margin + Math.max(0, width - bw - margin * 2) * s.x / 100
  const y = margin + Math.max(0, height - bh - margin * 2) * s.y / 100
  c.save(); c.translate(x, y); c.scale(u, u)
  c.fillStyle = `rgba(15,24,28,${s.opacity / 100})`
  c.beginPath(); c.roundRect(0, 0, s.hour12 ? 455 : 335, 118, 12); c.fill()
  const time = clockText(s)
  c.fillStyle = '#dceacb'; c.font = '76px "Arial Narrow", Arial'; c.fillText(time, 22, 88, s.hour12 ? 350 : 240)
  c.save(); c.translate(s.hour12 ? 400 : 287, 50); c.fillStyle = '#13bb68'
  c.beginPath(); c.arc(0, 0, 22, Math.PI, 0); c.quadraticCurveTo(25, 17, 0, 47); c.quadraticCurveTo(-25, 17, -22, 0); c.fill()
  c.fillStyle = '#152126'; c.beginPath(); c.arc(0, 0, 8, 0, Math.PI * 2); c.fill(); c.restore()
  c.fillStyle = s.accent; c.fillRect(0, 158, 8, blockHeight - 158)
  c.fillStyle = s.text; c.shadowColor = '#000'; c.shadowBlur = 4; c.shadowOffsetY = 1
  c.font = `${font}px Arial`
  c.fillText(dateText(s), 34, 207, bw / u - 40)
  lines.forEach((line, i) => c.fillText(line, 34, 286 + i * 53, bw / u - 40))
  c.font = '30px Arial'; c.fillText(`ID Foto: ${s.id}`, 34, blockHeight - 8, bw / u - 40)
  c.restore()
  drawCode(c, s, width, height, unit, margin)
}
