// Tocar (o arrastrar) sobre la foto para poner la marca de agua en una uña.
import { useRef, useState } from 'react'
import marcaUrl from '../assets/logo/marca.webp'
import type { PosMarca } from '../lib/marca'

export function EditorMarca({ src, pos, onCambio }: { src: string; pos: PosMarca; onCambio: (p: PosMarca) => void }) {
  const caja = useRef<HTMLDivElement>(null)
  const [prop, setProp] = useState<number | null>(null)       // ancho / alto de la foto
  const arrastrando = useRef(false)

  const mover = (e: React.PointerEvent) => {
    const r = caja.current!.getBoundingClientRect()
    onCambio({ ...pos, x: Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width)), y: Math.min(0.97, Math.max(0.03, (e.clientY - r.top) / r.height)) })
  }
  // ancho de la marca en % del ancho de la foto (tam se mide sobre el lado corto)
  const anchoPct = prop ? pos.tam * Math.min(1, 1 / prop) * 100 : pos.tam * 100

  return (
    <div className="editor-marca">
      <div ref={caja} className="editor-marca-foto" style={prop ? { aspectRatio: String(prop), width: `min(100%, calc(52vh * ${prop}))` } : undefined}
        onPointerDown={(e) => { arrastrando.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); mover(e) }}
        onPointerMove={(e) => { if (arrastrando.current) mover(e) }}
        onPointerUp={() => { arrastrando.current = false }}
        onPointerCancel={() => { arrastrando.current = false }}
        role="application" aria-label="Foto: toca la uña donde irá la marca de agua">
        <img src={src} alt="" draggable={false} onLoad={(e) => setProp(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
        <img className="editor-marca-bb" src={marcaUrl} alt="" draggable={false}
          style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, width: `${anchoPct}%` }} />
      </div>
      <label className="editor-marca-tam">
        <span>Tamaño</span>
        <input type="range" min={0.06} max={0.3} step={0.01} value={pos.tam}
          onChange={(e) => onCambio({ ...pos, tam: Number(e.target.value) })} aria-label="Tamaño de la marca" />
      </label>
      <p className="note">Toca la uña donde irá la marca. También puedes arrastrarla.</p>
    </div>
  )
}
