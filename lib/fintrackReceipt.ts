'use client'

const MAX_SIDE = 1600

/** Shrinks a receipt photo to a small JPEG and returns it as base64 (no data URL prefix). */
export async function readReceiptImage(file: File) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Gambar tidak bisa dibuka. Pakai foto JPG atau PNG.') })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', .8).split(',')[1]
}
