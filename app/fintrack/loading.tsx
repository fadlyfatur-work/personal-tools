export default function FintrackLoading() {
  return (
    <div className="ft-skeleton" role="status" aria-label="Memuat FinTrack">
      <div className="ft-skeleton-line" style={{ width: 142 }} />
      <div className="ft-skeleton-line" style={{ height: 210, marginTop: 28 }} />
      <div className="ft-skeleton-line" style={{ height: 112, marginTop: 16 }} />
    </div>
  )
}
