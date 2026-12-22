'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './timemark.module.css'

export function cameraVideoConstraints(portrait: boolean, facing: 'environment' | 'user'): MediaTrackConstraints {
  return {
    facingMode: { ideal: facing },
    width: { ideal: portrait ? 1080 : 1920 },
    height: { ideal: portrait ? 1920 : 1080 },
    aspectRatio: { ideal: portrait ? 9 / 16 : 16 / 9 },
  }
}

export function orientationMismatch(width: number, height: number, portrait: boolean) {
  if (!width || !height || width === height) return false
  return (height > width) !== portrait
}

// Source rectangle that object-fit: cover shows, so the capture matches the preview.
export function coverCrop(videoWidth: number, videoHeight: number, boxWidth: number, boxHeight: number) {
  if (!boxWidth || !boxHeight) return { sx: 0, sy: 0, sw: videoWidth, sh: videoHeight }
  const target = boxWidth / boxHeight
  if (videoWidth / videoHeight > target) {
    const sw = Math.round(videoHeight * target)
    return { sx: Math.round((videoWidth - sw) / 2), sy: 0, sw, sh: videoHeight }
  }
  const sh = Math.round(videoWidth / target)
  return { sx: 0, sy: Math.round((videoHeight - sh) / 2), sw: videoWidth, sh }
}

export default function Camera({ onCapture, onClose }: { onCapture: (file: File) => Promise<void>; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [ready, setReady] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [error, setError] = useState('')
  const [cover, setCover] = useState(false)
  const [portrait, setPortrait] = useState(() => typeof window === 'undefined' || window.innerHeight >= window.innerWidth)

  useEffect(() => {
    const updateOrientation = () => setPortrait(window.innerHeight >= window.innerWidth)
    window.addEventListener('resize', updateOrientation)
    window.addEventListener('orientationchange', updateOrientation)
    return () => {
      window.removeEventListener('resize', updateOrientation)
      window.removeEventListener('orientationchange', updateOrientation)
    }
  }, [])

  useEffect(() => {
    let disposed = false
    let stream: MediaStream | undefined
    const element = video.current
    // The stream size can change after play() and after applyConstraints, so recheck on every resize.
    const fit = () => { if (!disposed && element) setCover(orientationMismatch(element.videoWidth, element.videoHeight, portrait)) }
    element?.addEventListener('resize', fit)
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Kamera memerlukan HTTPS atau localhost. Kamu juga bisa mengunggah foto.')
        setReady(false)
        setError('')
        setCover(false)
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: cameraVideoConstraints(portrait, facing) })
        if (disposed) { stream.getTracks().forEach(track => track.stop()); return }
        if (!element) return
        element.srcObject = stream; await element.play()
        if (disposed || !orientationMismatch(element.videoWidth, element.videoHeight, portrait)) return
        // Some phones read width/height in sensor orientation, so a portrait request comes back landscape.
        const [track] = stream.getVideoTracks()
        try { await track?.applyConstraints(cameraVideoConstraints(!portrait, facing)) }
        catch { /* The camera keeps its current size; the cover fallback still applies. */ }
        fit()
      } catch (cause) {
        stream?.getTracks().forEach(track => track.stop())
        if (disposed) return
        const name = cause instanceof DOMException ? cause.name : ''
        setError(name === 'NotAllowedError' ? 'Izin kamera ditolak. Izinkan kamera di pengaturan browser atau unggah foto.' : name === 'NotFoundError' ? 'Kamera tidak ditemukan. Gunakan unggah foto.' : name === 'NotReadableError' ? 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut dan buka kamera kembali.' : cause instanceof Error ? cause.message : 'Kamera tidak dapat dibuka.')
      }
    }
    void start()
    return () => { disposed = true; element?.removeEventListener('resize', fit); stream?.getTracks().forEach(track => track.stop()) }
  }, [facing, portrait])

  async function capture() {
    if (!video.current?.videoWidth || capturing) return
    setCapturing(true)
    try {
      const source = video.current
      const { sx, sy, sw, sh } = cover ? coverCrop(source.videoWidth, source.videoHeight, source.clientWidth, source.clientHeight) : { sx: 0, sy: 0, sw: source.videoWidth, sh: source.videoHeight }
      const frame = document.createElement('canvas')
      frame.width = sw; frame.height = sh
      frame.getContext('2d')!.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh)
      const blob = await new Promise<Blob | null>(resolve => frame.toBlob(resolve, 'image/jpeg', .95))
      if (!blob) throw new Error('Gambar gagal diambil. Silakan coba lagi.')
      await onCapture(new File([blob], `kamera-${Date.now()}.jpg`, { type: 'image/jpeg' }))
    } catch { setError('Gambar gagal diambil. Silakan coba lagi.') }
    finally { setCapturing(false) }
  }

  return <div className={styles.camera}>
    <div className={styles.cameraView}>
      <video ref={video} data-fit={cover ? 'cover' : undefined} autoPlay muted playsInline aria-label="Pratinjau kamera" onCanPlay={() => setReady(true)} />
      {!ready && !error && <p role="status">Menunggu izin dan menyiapkan kamera…</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
    <div className={styles.cameraActions}>
      <button onClick={onClose} disabled={capturing}>Tutup kamera</button>
      <button disabled={!ready || capturing} onClick={() => { setReady(false); setError(''); setFacing(current => current === 'user' ? 'environment' : 'user') }}>Balik kamera</button>
      <button className={styles.primary} disabled={!ready || capturing || !!error} onClick={() => void capture()}>{capturing ? 'Mengambil…' : 'Ambil foto'}</button>
    </div>
  </div>
}
