// Portafolio público para clientes: se abre con un link por WhatsApp, sin cuentas.

import { useEffect, useMemo, useRef, useState } from 'react'
import completo from '../assets/logo/completo.webp'
import marca from '../assets/logo/marca.webp'

interface ObraPublica { id: string; titulo: string; tipo: 'manicura' | 'pedicura'; medio: 'foto' | 'video'; url: string; fecha: string }
interface Datos { estudio: { nombre: string; whatsapp: string; codigo_pais: string }; obras: ObraPublica[] }
type Filtro = 'todo' | 'manicura' | 'pedicura' | 'video'

const API = 'https://fwzlkiowigpnkhjffzpr.supabase.co/functions/v1/brava-portafolio'
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo')

async function cargar(): Promise<Datos> {
  if (DEMO) return (await import('./demo')).datosDemo()
  const r = await fetch(API)
  if (!r.ok) throw new Error('no_disponible')
  return r.json()
}

function whatsapp(d: Datos, texto: string) {
  const dig = (d.estudio.whatsapp ?? '').replace(/\D/g, '')
  if (!dig) return ''
  const num = dig.length <= 8 ? (d.estudio.codigo_pais || '505') + dig : dig
  const movil = /iphone|ipad|ipod|android/i.test(navigator.userAgent)
  return movil ? `whatsapp://send?phone=${num}&text=${encodeURIComponent(texto)}` : `https://wa.me/${num}?text=${encodeURIComponent(texto)}`
}

const ETIQUETA = { manicura: 'Manicura', pedicura: 'Pedicura' }

export function PortafolioPublico() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState(false)
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const [abierta, setAbierta] = useState<number | null>(null)

  useEffect(() => {
    cargar().then((d) => {
      setDatos(d)
      // link directo a una foto (?foto=id): se abre en grande
      const id = new URLSearchParams(location.search).get('foto')
      const i = id ? d.obras.findIndex((o) => o.id === id) : -1
      if (i >= 0) setAbierta(i)
    }).catch(() => setError(true))
  }, [])

  const obras = useMemo(() => (datos?.obras ?? []).filter((o) => filtro === 'todo' || (filtro === 'video' ? o.medio === 'video' : o.tipo === filtro)), [datos, filtro])
  const cuenta = (f: Filtro) => (datos?.obras ?? []).filter((o) => f === 'todo' || (f === 'video' ? o.medio === 'video' : o.tipo === f)).length

  const agendar = datos ? whatsapp(datos, 'Hola 💅 Vi su portafolio y quiero agendar una cita.') : ''

  return (
    <div className="p-app" onContextMenu={(e) => e.preventDefault()}>
      <header className="p-cabeza">
        <img className="p-logo" src={completo} alt="Brava e' Bella Nail's Studio" />
        <h1 className="p-titulo">Nuestros trabajos</h1>
        <p className="p-sub">Manicura y pedicura hechas con amor. Toca una foto para verla grande.</p>
      </header>

      {error && <p className="p-vacio">No se pudo cargar el portafolio. Revisa tu conexión e intenta de nuevo.</p>}
      {!datos && !error && <div className="p-cargando" aria-label="Cargando" />}

      {datos && datos.obras.length > 0 && (
        <nav className="p-filtros" aria-label="Filtrar trabajos">
          {([['todo', 'Todo'], ['manicura', 'Manicura'], ['pedicura', 'Pedicura'], ['video', 'Videos']] as const)
            .filter(([f]) => f === 'todo' || cuenta(f) > 0)
            .map(([f, l]) => (
              <button key={f} type="button" className="p-chip" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>{l}</button>
            ))}
        </nav>
      )}

      {datos && datos.obras.length === 0 && <p className="p-vacio">Muy pronto verás aquí nuestros trabajos ✨</p>}

      <main className="p-galeria">
        {obras.map((o, i) => (
          <button key={o.id} type="button" className="p-tile" onClick={() => setAbierta(i)} aria-label={`${o.titulo || ETIQUETA[o.tipo]}${o.medio === 'video' ? ', video' : ''}`}>
            {o.medio === 'video'
              ? <video src={o.url + '#t=0.1'} muted playsInline preload="metadata" />
              : <img src={o.url} alt="" loading="lazy" draggable={false} />}
            {o.medio === 'video' && <span className="p-play" aria-hidden="true">▶</span>}
            {o.medio === 'video' && <img className="p-marca" src={marca} alt="" aria-hidden="true" draggable={false} />}
          </button>
        ))}
      </main>

      <footer className="p-pie">{datos?.estudio.nombre ?? "Brava e' Bella Nail's Studio"}</footer>

      {agendar && abierta === null && (
        <div className="p-barra">
          <a className="p-btn" href={agendar} target={agendar.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">Agendar mi cita</a>
        </div>
      )}

      {datos && abierta !== null && obras[abierta] && (
        <Visor obras={obras} i={abierta} datos={datos} onCambiar={setAbierta} onCerrar={() => setAbierta(null)} />
      )}
    </div>
  )
}

function Visor({ obras, i, datos, onCambiar, onCerrar }: { obras: ObraPublica[]; i: number; datos: Datos; onCambiar: (i: number) => void; onCerrar: () => void }) {
  const o = obras[i]
  const toque = useRef<number | null>(null)
  const ir = (d: number) => onCambiar((i + d + obras.length) % obras.length)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
      if (e.key === 'ArrowRight') ir(1)
      if (e.key === 'ArrowLeft') ir(-1)
    }
    window.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = '' }
  })
  const link = `${location.origin}${location.pathname}?foto=${o.id}`
  const quiero = whatsapp(datos, `Hola 💅 Vi su portafolio y me encantó este diseño de ${ETIQUETA[o.tipo].toLowerCase()}${o.titulo ? ` («${o.titulo}»)` : ''}. Quiero agendar una cita para hacérmelo.\n\nEs este: ${link}`)

  // La foto se prepara al abrirla: el teléfono solo deja compartir justo después del toque.
  const [archivo, setArchivo] = useState<File | null>(null)
  useEffect(() => {
    setArchivo(null)
    if (!('canShare' in navigator)) return
    let vivo = true
    fetch(o.url).then((r) => r.blob()).then((b) => {
      const f = new File([b], `diseno.${o.medio === 'video' ? (b.type.split('/')[1]?.replace('quicktime', 'mov') || 'mp4') : 'jpg'}`, { type: b.type || 'image/jpeg' })
      if (vivo && navigator.canShare?.({ files: [f] })) setArchivo(f)
    }).catch(() => {})
    return () => { vivo = false }
  }, [o.id, o.url, o.medio])
  const enviarFoto = async () => {
    if (!archivo) return
    const texto = `Hola 💅 Quiero este diseño. Es este: ${link}`
    try {
      if (navigator.canShare?.({ files: [archivo], text: texto })) await navigator.share({ files: [archivo], text: texto })
      else await navigator.share({ files: [archivo] })
    } catch { /* cancelado */ }
  }
  return (
    <div className="p-visor" role="dialog" aria-modal="true" aria-label={o.titulo || ETIQUETA[o.tipo]} onContextMenu={(e) => e.preventDefault()}
      onTouchStart={(e) => { toque.current = e.touches[0].clientX }}
      onTouchEnd={(e) => {
        if (toque.current === null) return
        const dx = e.changedTouches[0].clientX - toque.current
        if (Math.abs(dx) > 50) ir(dx < 0 ? 1 : -1)
        toque.current = null
      }}>
      <button type="button" className="p-cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
      <div className="p-medio">
        {o.medio === 'video'
          ? <><video key={o.id} src={o.url} controls controlsList="nodownload" disablePictureInPicture autoPlay playsInline loop /><img className="p-marca p-marca-grande" src={marca} alt="" aria-hidden="true" draggable={false} /></>
          : <img key={o.id} src={o.url} alt={o.titulo || ETIQUETA[o.tipo]} draggable={false} />}
      </div>
      {obras.length > 1 && (
        <>
          <button type="button" className="p-flecha p-izq" onClick={() => ir(-1)} aria-label="Anterior">‹</button>
          <button type="button" className="p-flecha p-der" onClick={() => ir(1)} aria-label="Siguiente">›</button>
        </>
      )}
      <div className="p-info">
        <div className="p-titulo-obra">
          <b>{o.titulo || ETIQUETA[o.tipo]}</b>
          <span>{ETIQUETA[o.tipo]} · {i + 1} de {obras.length}</span>
        </div>
        <div className="p-acciones">
          {archivo && (
            <button type="button" className="p-btn-foto" onClick={enviarFoto} aria-label="Enviar la foto por WhatsApp u otra app">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
              <span>Foto</span>
            </button>
          )}
          {quiero && <a className="p-btn" href={quiero} target={quiero.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">Quiero este diseño</a>}
        </div>
      </div>
    </div>
  )
}
