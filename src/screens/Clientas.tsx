// Catálogo de clientas y ficha de cada una (con su historial y «Agendar cita»).

import { useMemo, useState } from 'react'
import { EnlaceMensaje, Header, Icon, Sheet, useUI } from '../components/ui'
import { enlaceMensaje } from '../lib/enlaces'
import { dinero, ETIQUETA_ESTADO, ETIQUETA_TIPO, fechaLarga, hora, mayus } from '../lib/format'
import { useStore } from '../lib/store'
import type { Cita, Clienta } from '../lib/types'

const corta = (iso: string) => new Date(iso).toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric' })

function resumenCitas(citas: Cita[], clientaId: string) {
  const suyas = citas.filter((c) => c.clientaId === clientaId).sort((a, b) => b.inicio.localeCompare(a.inicio))
  const ahora = new Date().toISOString()
  const atendidas = suyas.filter((c) => c.estado === 'atendida')
  return {
    suyas,
    atendidas: atendidas.length,
    gastado: atendidas.reduce((s, c) => s + c.total, 0),
    ultima: atendidas[0]?.inicio ?? null,
    proxima: suyas.filter((c) => c.estado === 'agendada' && c.inicio > ahora).sort((a, b) => a.inicio.localeCompare(b.inicio))[0] ?? null,
  }
}

export function Clientas() {
  const { db } = useStore()
  const ui = useUI()
  const [buscar, setBuscar] = useState('')

  const filas = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    const qd = q.replace(/\D/g, '')
    return db.clientas
      .filter((c) => !q || c.nombre.toLowerCase().includes(q) || (qd.length >= 3 && c.telefono.replace(/\D/g, '').includes(qd)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map((c) => ({ c, r: resumenCitas(db.citas, c.id) }))
  }, [db.clientas, db.citas, buscar])

  return (
    <main className="screen">
      <Header title="Clientas" sub={`${db.clientas.length} ${db.clientas.length === 1 ? 'clienta' : 'clientas'}`} />
      <button type="button" className="btn btn-primary btn-block" onClick={() => ui.verClienta(null)}>
        <Icon name="plus" size={17} /> Nueva clienta
      </button>
      {db.clientas.length > 0 && (
        <input className="input" type="search" placeholder="Buscar por nombre o número" aria-label="Buscar clienta"
          value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      )}
      {db.clientas.length === 0 ? (
        <div className="card empty">Aún no hay clientas. Agrega la primera o agéndale una cita con el botón +.</div>
      ) : (
        <div className="card list">
          {filas.map(({ c, r }) => (
            <button key={c.id} type="button" className="row club-row" onClick={() => ui.verClienta(c.id)}>
              <span className="inicial">{c.nombre.trim().charAt(0).toUpperCase()}</span>
              <span className="row-main">
                <span className="row-title">{c.nombre}</span>
                <span className="row-sub">
                  {r.proxima ? `Próxima: ${new Date(r.proxima.inicio).toLocaleDateString('es-NI', { weekday: 'short', day: 'numeric', month: 'short' })} · ${hora(new Date(r.proxima.inicio))}`
                    : r.ultima ? `Última visita: ${corta(r.ultima)}` : c.telefono || 'Sin citas todavía'}
                </span>
              </span>
              <Icon name="next" size={18} />
            </button>
          ))}
          {filas.length === 0 && <div className="empty">Nadie coincide con «{buscar}».</div>}
        </div>
      )}
    </main>
  )
}

export function ClientaFicha({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { db } = useStore()
  const ui = useUI()
  const aj = db.ajustes
  const clienta = id ? db.clientas.find((c) => c.id === id) : undefined
  const [editando, setEditando] = useState(!clienta)

  if (id && !clienta) return null
  if (editando) {
    return (
      <EditarClienta clienta={clienta} onClose={() => (clienta ? setEditando(false) : onClose())}
        onGuardada={(nuevoId) => { if (!clienta) { ui.avisar('Clienta guardada'); ui.verClienta(nuevoId) } else setEditando(false) }} />
    )
  }
  const c = clienta!
  const r = resumenCitas(db.citas, c.id)
  const chat = enlaceMensaje(c.telefono, `Hola ${c.nombre.trim().split(/\s+/)[0]} 💅`, aj)

  return (
    <Sheet title={c.nombre} onClose={onClose}
      footer={<button type="button" className="btn btn-primary btn-block" onClick={() => ui.nuevaCita({ clientaId: c.id })}><Icon name="plus" size={17} /> Agendar cita</button>}>
      <div className="grid-2">
        <EnlaceMensaje url={chat} className="btn" sinNumero={() => ui.avisar('Esta clienta no tiene número guardado.')}>
          <Icon name="chat" size={17} /> {aj.canal === 'sms' ? 'Mensaje' : 'WhatsApp'}
        </EnlaceMensaje>
        <button type="button" className="btn" onClick={() => setEditando(true)}>Editar datos</button>
      </div>

      <div className="ficha-datos">
        <div><b>{r.atendidas}</b><span>{r.atendidas === 1 ? 'visita' : 'visitas'}</span></div>
        <div><b>{dinero(r.gastado, aj.moneda)}</b><span>en total</span></div>
        <div><b>{r.ultima ? new Date(r.ultima).toLocaleDateString('es-NI', { day: 'numeric', month: 'short' }) : '—'}</b><span>última visita</span></div>
      </div>

      <div className="card list">
        <div className="row"><span className="row-main"><span className="row-sub">Teléfono</span><span className="row-title">{c.telefono || 'Sin teléfono'}</span></span></div>
        {c.notas && <div className="row"><span className="row-main"><span className="row-sub">Notas</span><span className="row-title" style={{ whiteSpace: 'pre-wrap', fontWeight: 400 }}>{c.notas}</span></span></div>}
      </div>

      {r.proxima && (
        <section className="field">
          <span className="label">Próxima cita</span>
          <FilaCita c={r.proxima} onClick={() => ui.verCita(r.proxima!.id)} />
        </section>
      )}

      <section className="field">
        <span className="label">Historial</span>
        {r.suyas.length === 0 ? <div className="card empty">Todavía no tiene citas.</div> : (
          <div className="card list">
            {r.suyas.filter((x) => x.id !== r.proxima?.id).slice(0, 25).map((x) => <FilaCita key={x.id} c={x} onClick={() => ui.verCita(x.id)} plano />)}
          </div>
        )}
      </section>
    </Sheet>
  )
}

function FilaCita({ c, onClick, plano }: { c: Cita; onClick: () => void; plano?: boolean }) {
  const { db } = useStore()
  const d = new Date(c.inicio)
  return (
    <button type="button" className={plano ? 'row' : 'card row'} style={plano ? undefined : { borderRadius: 16, width: '100%' }} onClick={onClick}>
      <span className="row-main">
        <span className="row-title">{mayus(fechaLarga(d))} · {hora(d)}</span>
        <span className="row-sub">{ETIQUETA_TIPO[c.tipo]} · {dinero(c.total, db.ajustes.moneda)}{c.estado !== 'agendada' ? ` · ${ETIQUETA_ESTADO[c.estado]}` : ''}</span>
      </span>
      <Icon name="next" size={18} />
    </button>
  )
}

function EditarClienta({ clienta, onClose, onGuardada }: { clienta?: Clienta; onClose: () => void; onGuardada: (id: string) => void }) {
  const { db, acc } = useStore()
  const [nombre, setNombre] = useState(clienta?.nombre ?? '')
  const [telefono, setTelefono] = useState(clienta?.telefono ?? '')
  const [notas, setNotas] = useState(clienta?.notas ?? '')
  const [error, setError] = useState('')

  const repetida = useMemo(() => {
    const d = telefono.replace(/\D/g, '')
    return d.length >= 7 ? db.clientas.find((c) => c.id !== clienta?.id && c.telefono.replace(/\D/g, '').endsWith(d.slice(-8))) : undefined
  }, [telefono, db.clientas, clienta?.id])

  const guardar = () => {
    if (!nombre.trim()) return setError('Escribe el nombre.')
    onGuardada(acc.guardarClienta({ id: clienta?.id, nombre, telefono, notas }))
  }

  return (
    <Sheet title={clienta ? 'Editar clienta' : 'Nueva clienta'} onClose={onClose}
      footer={<button type="button" className="btn btn-primary btn-block" onClick={guardar}>Guardar</button>}>
      <div className="field">
        <label className="label" htmlFor="cl-nombre">Nombre</label>
        <input id="cl-nombre" className="input" autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </div>
      <div className="field">
        <label className="label" htmlFor="cl-tel">WhatsApp</label>
        <input id="cl-tel" className="input" type="tel" inputMode="tel" placeholder="8888 8888" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
      </div>
      {repetida && <p className="note">Ojo: ese número ya es de {repetida.nombre}.</p>}
      <div className="field">
        <label className="label" htmlFor="cl-notas">Notas</label>
        <textarea id="cl-notas" className="input" rows={3} placeholder="Alergias, forma de uña favorita, colores…" value={notas} onChange={(e) => setNotas(e.target.value)} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </Sheet>
  )
}
