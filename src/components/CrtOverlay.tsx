/** Scanlines, vignette, a slow refresh sweep and a very faint flicker over everything. */
export function CrtOverlay() {
  return (
    <div className="crt" aria-hidden="true">
      <div className="crt-scan" />
      <div className="crt-sweep" />
      <div className="crt-flicker" />
      <div className="crt-vignette" />
    </div>
  )
}
