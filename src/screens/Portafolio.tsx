import { useEffect, useMemo, useRef, useState } from 'react'
import { ConfirmButton } from '../components/ConfirmButton'
import { Header, Icon, Segmented, Sheet, Switch, useUI } from '../components/ui'
import { urlApp } from '../lib/supabase'
import { EditorMarca } from '../components/EditorMarca'
import { MARCA_INICIAL, marcarFoto, type PosMarca } from '../lib/marca'
import { fechaLarga, mayus } from '../lib/format'
import { prepararFoto, useArchivo } from '../lib/media'
import { descargarArchivo } from '../lib/remoto'
import { useStore } from '../lib/store'
import type { Obra, TipoTratamiento } from '../lib/types'

type Filtro = 'todo' | 'manicura' | 'pedicura' | 'video'

export function Portafolio() {
  const { db } = useStore()
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const [subiendo, setSubiendo] = useState<File[] | null>(null)
  const [viendo, setViendo] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const cuenta = (f: Filtro) => db.portafolio.filter((o) => f === 'todo' || (f === 'video' ? o.medio === 'video' : o.tipo === f)).length
  const obras = db.portafolio.filter((o) => filtro === 'todo' || (filtro === 'video' ? o.medio === 'video' : o.tipo === filtro))
  const filtros: { id: Filtro; label: string }[] = [
    { id: 'todo', label: 'Todo' }, { id: 'manicura', label: 'Manicura' }, { id: 'pedicura', label: 'Pedicura' }, { id: 'video', label: 'Videos' },
  ]

  return (
    <main className="screen">
      <Header title="Portafolio" sub={`${db.portafolio.length} ${db.portafolio.length === 1 ? 'trabajo' : 'trabajos'}`}>
        <button type="button" className="btn btn-primary" onClick={() => input.current?.click()}>
          <Icon name="plus" size={16} stroke={2.2} /> Subir
        </button>
      </Header>
      <input ref={input} className="hidden-input" type="file" accept="image/*,video/*" multiple tabIndex={-1} aria-hidden="true"
        onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) setSubiendo(f); e.target.value = '' }} />

      <CompartirPortafolio total={db.portafolio.filter((o) => o.visible !== false).length} />

      <div className="chips" role="group" aria-label="Filtrar">
        {filtros.map((f) => (
          <button key={f.id} type="button" className="chip" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
            {f.label} {cuenta(f.id)}
          </button>
        ))}
      </div>

      {obras.length > 0 ? (
        <div className="gallery">
          {obras.map((o) => <Mosaico key={o.id} obra={o} onClick={() => setViendo(o.id)} />)}
        </div>
      ) : (
        <div className="card empty">
          <span>{db.portafolio.length ? 'No hay trabajos con este filtro.' : 'Sube fotos y videos de tus trabajos para mostrarlos a tus clientes.'}</span>
          {!db.portafolio.length && <button type="button" className="btn btn-primary" onClick={() => input.current?.click()}>Subir el primero</button>}
        </div>
      )}

      {subiendo && <Subir archivos={subiendo} onClose={() => setSubiendo(null)} />}
      {viendo && <Visor id={viendo} onClose={() => setViendo(null)} />}
    </main>
  )
}

export const urlPortafolio = () => new URL('portafolio/', urlApp()).toString()

/** Link público del portafolio: se manda por WhatsApp (eliges el chat) o se copia. */
function CompartirPortafolio({ total }: { total: number }) {
  const ui = useUI()
  const texto = `✨ Mira mis trabajos 💅\nAquí está mi portafolio de uñas, con fotos y videos:\n${urlPortafolio()}\n\nSi te gusta alguno, agenda tu cita por aquí mismo 💖`
  const movil = /iphone|ipad|ipod|android/i.test(navigator.userAgent)
  const url = movil ? `whatsapp://send?text=${encodeURIComponent(texto)}` : `https://wa.me/?text=${encodeURIComponent(texto)}`
  const copiar = async () => {
    try { await navigator.clipboard.writeText(urlPortafolio()); ui.avisar('Link copiado') } catch { ui.avisar('No se pudo copiar') }
  }
  return (
    <div className="card card-pad compartir-portafolio">
      <div className="row-main">
        <span className="row-title">Link para tus clientes</span>
        <span className="row-sub">{total ? `${total} ${total === 1 ? 'trabajo visible' : 'trabajos visibles'} · se actualiza solo` : 'Sube trabajos para que aparezcan en el link'}</span>
      </div>
      <div className="grid-2">
        <a className="btn btn-primary" href={url} target={url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">
          <Icon name="chat" size={17} /> WhatsApp
        </a>
        <button type="button" className="btn" onClick={copiar}>Copiar link</button>
      </div>
    </div>
  )
}

function Mosaico({ obra, onClick }: { obra: Obra; onClick: () => void }) {
  const url = useArchivo(obra.ruta)
  const oculto = obra.visible === false
  return (
    <button type="button" className="tile" data-oculto={oculto || undefined} onClick={onClick} aria-label={`${obra.titulo || 'Trabajo'}, ${obra.medio}${oculto ? ', oculto del link' : ''}`}>
      {url && (obra.medio === 'video'
        ? <video src={url + '#t=0.1'} muted playsInline preload="metadata" />
        : <img src={url} alt="" loading="lazy" />)}
      {obra.medio === 'video' && <span className="badge">Video</span>}
      {oculto && <span className="badge badge-oculto">Oculto</span>}
    </button>
  )
}

function Subir({ archivos, onClose }: { archivos: File[]; onClose: () => void }) {
  const { acc } = useStore()
  const ui = useUI()
  const [titulo, setTitulo] = useState('')
  const [tipo, setTipo] = useState<TipoTratamiento>('manicura')
  const [guardando, setGuardando] = useState(false)
  const fotos = archivos.filter((f) => f.type.startsWith('image/')).length
  const videos = archivos.filter((f) => f.type.startsWith('video/')).length
  const soloFotos = useMemo(() => archivos.filter((f) => f.type.startsWith('image/')), [archivos])
  const [vistas, setVistas] = useState<string[]>([])
  useEffect(() => {
    const u = soloFotos.map((f) => URL.createObjectURL(f))
    setVistas(u)
    return () => u.forEach((x) => URL.revokeObjectURL(x))
  }, [soloFotos])
  const [marcas, setMarcas] = useState<PosMarca[]>(() => soloFotos.map(() => ({ ...MARCA_INICIAL })))
  const [actual, setActual] = useState(0)

  const guardar = async () => {
    setGuardando(true)
    try {
      for (const f of archivos) {
        const medio = f.type.startsWith('video/') ? 'video' : 'foto'
        const blob = medio === 'foto' ? await prepararFoto(f) : f
        const i = soloFotos.indexOf(f)
        if (medio === 'foto') {
          await acc.agregarObra({ titulo: titulo.trim(), tipo, medio, marcada: true }, await marcarFoto(blob, marcas[Math.max(0, i)]))
        } else {
          await acc.agregarObra({ titulo: titulo.trim(), tipo, medio }, blob)
        }
      }
      ui.avisar(archivos.length === 1 ? 'Trabajo agregado' : `${archivos.length} trabajos agregados`)
      onClose()
    } catch {
      ui.avisar('No se pudo subir. Revisa la señal e intenta de nuevo.')
      setGuardando(false)
    }
  }

  return (
    <Sheet title="Agregar al portafolio" onClose={onClose}
      footer={<button type="button" className="btn btn-primary btn-block" disabled={guardando} onClick={guardar}>{guardando ? 'Subiendo…' : 'Guardar'}</button>}>
      <p className="sub">
        {[fotos ? `${fotos} ${fotos === 1 ? 'foto' : 'fotos'}` : '', videos ? `${videos} ${videos === 1 ? 'video' : 'videos'}` : ''].filter(Boolean).join(' y ')}
      </p>
      <div className="field">
        <label className="label" htmlFor="p-titulo">Nombre del trabajo</label>
        <input id="p-titulo" className="input" placeholder="Francesa clásica, nail art floral…" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      </div>
      <Segmented label="Tipo" value={tipo} onChange={setTipo}
        options={[{ value: 'manicura', label: 'Manicura' }, { value: 'pedicura', label: 'Pedicura' }]} />
      {fotos > 0 && (
        <>
          <span className="label">Marca de agua</span>
          {fotos > 1 && (
            <div className="marca-nav">
              <button type="button" className="icon-btn" aria-label="Foto anterior" disabled={actual === 0} onClick={() => setActual(actual - 1)}><Icon name="back" size={18} /></button>
              <span>Foto {actual + 1} de {fotos}</span>
              <button type="button" className="icon-btn" aria-label="Foto siguiente" disabled={actual === fotos - 1} onClick={() => setActual(actual + 1)}><Icon name="next" size={18} /></button>
            </div>
          )}
          {vistas[actual] && (
            <EditorMarca key={actual} src={vistas[actual]} pos={marcas[actual]}
              onCambio={(p) => setMarcas((m) => m.map((x, i) => (i === actual ? p : x)))} />
          )}
        </>
      )}
    </Sheet>
  )
}

function Visor({ id, onClose }: { id: string; onClose: () => void }) {
  const { db, acc } = useStore()
  const ui = useUI()
  const obra = db.portafolio.find((o) => o.id === id)
  const url = useArchivo(obra?.ruta ?? null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [marcando, setMarcando] = useState(false)
  useEffect(() => {
    if (!obra) return
    let vivo = true
    descargarArchivo(obra.ruta).then((blob) => {
      if (!vivo || !blob) return
      const ext = obra.medio === 'video' ? (blob.type.split('/')[1]?.replace('quicktime', 'mov') || 'mp4') : 'jpg'
      setArchivo(new File([blob], `${(obra.titulo || 'trabajo').replace(/[^\w\- ]/g, '')}.${ext}`, { type: blob.type || (obra.medio === 'video' ? 'video/mp4' : 'image/jpeg') }))
    })
    return () => { vivo = false }
  }, [obra?.ruta]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!obra) return null

  const compartir = async () => {
    const archivoCompartir = archivo
    if (!archivoCompartir) return
    const nombre = obra.titulo || (obra.tipo === 'manicura' ? 'Manicura' : 'Pedicura')
    const link = obra.visible !== false ? `${urlPortafolio()}?foto=${obra.id}` : urlPortafolio()
    const texto = `💅 ${nombre} · ${db.ajustes.nombreEstudio}\nMira más trabajos y agenda tu cita aquí:\n${link}`
    try {
      if (navigator.canShare?.({ files: [archivoCompartir], text: texto })) {
        await navigator.share({ files: [archivoCompartir], text: texto })
      } else if (navigator.canShare?.({ files: [archivoCompartir] })) {
        await navigator.share({ files: [archivoCompartir] })
      } else {
        ui.avisar('Este navegador no permite compartir archivos.')
      }
    } catch {
      /* compartir cancelado */
    }
  }

  return (
    <Sheet title={obra.titulo || 'Trabajo'} onClose={onClose}>
      {url && (obra.medio === 'video'
        ? <video className="viewer-media" src={url} controls playsInline />
        : <img className="viewer-media" src={url} alt={obra.titulo || 'Trabajo del portafolio'} />)}
      <p className="sub">{obra.tipo === 'manicura' ? 'Manicura' : 'Pedicura'} · {mayus(fechaLarga(new Date(obra.creadoEn)))}</p>
      {obra.medio === 'foto' && !obra.marcada && (
        <div className="card row">
          <span className="row-main">
            <span className="row-title">Sin marca de agua</span>
            <span className="row-sub">Toca «Poner» y elige la uña</span>
          </span>
          <button type="button" className="btn btn-primary" disabled={!archivo} onClick={() => setMarcando(true)}>Poner</button>
        </div>
      )}
      {marcando && archivo && <MarcarExistente obra={obra} original={archivo} onClose={() => setMarcando(false)} />}
      <div className="card row">
        <span className="row-main">
          <span className="row-title">Mostrar en el link para clientes</span>
          <span className="row-sub">{obra.visible !== false ? 'Se ve en tu portafolio público' : 'Oculto: solo lo ves tú'}</span>
        </span>
        <Switch label="Mostrar en el link para clientes" checked={obra.visible !== false} onChange={(v) => acc.mostrarObra(obra.id, v)} />
      </div>
      <div className="grid-2">
        <button type="button" className="btn" disabled={!archivo} onClick={compartir}><Icon name="share" size={17} /> {archivo ? 'Compartir' : 'Preparando…'}</button>
        <ConfirmButton onConfirm={() => { acc.borrarObra(id); onClose(); ui.avisar('Trabajo borrado') }}>
          <Icon name="trash" size={17} /> Borrar
        </ConfirmButton>
      </div>
    </Sheet>
  )
}

function MarcarExistente({ obra, original, onClose }: { obra: Obra; original: File; onClose: () => void }) {
  const { acc } = useStore()
  const ui = useUI()
  const [vista, setVista] = useState('')
  useEffect(() => {
    const u = URL.createObjectURL(original)
    setVista(u)
    return () => URL.revokeObjectURL(u)
  }, [original])
  const [pos, setPos] = useState<PosMarca>({ ...MARCA_INICIAL })
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    setGuardando(true)
    try {
      await acc.marcarObra(obra.id, await marcarFoto(original, pos))
      ui.avisar('Marca de agua guardada')
      onClose()
    } catch {
      ui.avisar('No se pudo guardar. Revisa la señal e intenta de nuevo.')
      setGuardando(false)
    }
  }
  return (
    <Sheet title="Marca de agua" onClose={onClose}
      footer={<button type="button" className="btn btn-primary btn-block" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar marca'}</button>}>
      {vista && <EditorMarca src={vista} pos={pos} onCambio={setPos} />}
      <p className="note">La foto se reemplaza por la versión con marca. Tu original queda en tu teléfono.</p>
    </Sheet>
  )
}
