// Club de fidelización: clientas y sus tarjetas, programas de sellos y mensajes.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ConfirmButton } from '../components/ConfirmButton'
import { EnlaceMensaje, Header, Icon, Segmented, Sheet, Switch, useUI } from '../components/ui'
import {
  borrarPrograma, canjear, destinatarias, enviarMensaje, guardarPrograma, leerMensajes, leerPanel, leerProgramas,
  selloManual, textoInvitacion, type Audiencia, type ClientaClub, type MensajeEnviado, type Programa, type TarjetaPanel,
} from '../lib/club'
import { enlaceMensaje } from '../lib/enlaces'
import { mayus, uid } from '../lib/format'
import { useStore } from '../lib/store'

type Pestana = 'clientas' | 'programas' | 'mensajes'

export function Club() {
  const { db } = useStore()
  const ui = useUI()
  const aj = db.ajustes
  const [pestana, setPestana] = useState<Pestana>('clientas')
  const [clientas, setClientas] = useState<ClientaClub[] | null>(null)
  const [programas, setProgramas] = useState<Programa[]>([])
  const [mensajes, setMensajes] = useState<MensajeEnviado[]>([])
  const [error, setError] = useState<string | null>(null)
  const [verClienta, setVerClienta] = useState<string | null>(null)
  const [editar, setEditar] = useState<Programa | null>(null)
  const [promo, setPromo] = useState<{ para?: string[] } | null>(null)

  const recargar = useCallback(async () => {
    try {
      const [c, p, m] = await Promise.all([leerPanel(), leerProgramas(), leerMensajes()])
      setClientas(c)
      setProgramas(p)
      setMensajes(m)
      setError(null)
    } catch (e) {
      setError(/fetch|Load failed|network/i.test(String((e as Error).message)) ? 'El Club necesita señal. Revisa la conexión.' : 'No se pudo cargar el Club: ' + (e as Error).message)
    }
  }, [])
  useEffect(() => { void recargar() }, [recargar])

  const enClub = clientas?.filter((c) => c.club_desde).length ?? 0
  const premios = clientas?.reduce((s, c) => s + c.tarjetas.reduce((x, t) => x + t.premios_listos, 0), 0) ?? 0
  const generales = programas.filter((p) => p.alcance === 'general')
  const clienta = clientas?.find((c) => c.id === verClienta) ?? null

  const nuevoPrograma = (clientaId?: string): Programa => ({
    id: uid(), nombre: clientaId ? 'Tarjeta especial' : 'Tarjeta de siempre', sellos_meta: 8, premio: '',
    alcance: clientaId ? 'personal' : 'general', clienta_id: clientaId ?? null, reemplaza_general: false,
    sellos_por_cita: 1, sellos_por_ambas: 2, servicio: 'todos', activo: true, desde: null, hasta: null,
  })

  return (
    <main className="screen">
      <Header title={aj.nombreClub || 'Club'} sub={clientas ? `${enClub} en el Club · ${premios} ${premios === 1 ? 'premio' : 'premios'} por entregar` : 'Cargando…'} />
      <Segmented label="Sección del Club" value={pestana} onChange={setPestana}
        options={[{ value: 'clientas', label: 'Clientes' }, { value: 'programas', label: 'Tarjetas' }, { value: 'mensajes', label: 'Mensajes' }]} />

      {error && (
        <div className="error" role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span>{error}</span>
          <button type="button" className="btn" onClick={() => void recargar()}>Reintentar</button>
        </div>
      )}

      {clientas && generales.length === 0 && pestana !== 'programas' && (
        <div className="card card-pad club-aviso">
          <span className="section-title">Crea tu tarjeta de sellos</span>
          <span className="note">Elige cuántos sellos y qué premio. Cada cita «Atendida» suma sellos sola.</span>
          <button type="button" className="btn btn-primary" onClick={() => setEditar(nuevoPrograma())}>Crear tarjeta</button>
        </div>
      )}

      {pestana === 'clientas' && clientas && (
        <Clientas clientas={clientas} onVer={setVerClienta} />
      )}
      {pestana === 'programas' && clientas && (
        <Programas programas={programas} clientas={clientas} onEditar={setEditar} onNuevo={() => setEditar(nuevoPrograma())} />
      )}
      {pestana === 'mensajes' && clientas && (
        <Mensajes mensajes={mensajes} onNuevo={() => setPromo({})} />
      )}

      {clienta && (
        <ClientaSheet c={clienta} onClose={() => setVerClienta(null)} recargar={recargar}
          onMensaje={() => { setVerClienta(null); setPromo({ para: [clienta.id] }) }}
          onPersonal={() => { setVerClienta(null); setEditar(nuevoPrograma(clienta.id)) }} />
      )}
      {editar && (
        <ProgramaSheet p={editar} clientas={clientas ?? []} onClose={() => setEditar(null)}
          onGuardado={async (texto) => { setEditar(null); ui.avisar(texto); await recargar() }} />
      )}
      {promo && clientas && (
        <PromoSheet clientas={clientas} para={promo.para} onClose={() => setPromo(null)}
          onEnviado={async (texto) => { setPromo(null); ui.avisar(texto); setPestana('mensajes'); await recargar() }} />
      )}
    </main>
  )
}

// ——— Clientas ———

function Sellitos({ t }: { t: TarjetaPanel }) {
  const n = Math.min(t.meta, 10)
  return (
    <span className="sellitos" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <i key={i} data-lleno={i < Math.round((t.sellos / t.meta) * n) || undefined} />)}
    </span>
  )
}

function resumen(c: ClientaClub) {
  if (!c.club_desde) return 'Aún no entra al Club'
  const t = c.tarjetas[0]
  if (!t) return 'En el Club'
  const listos = c.tarjetas.reduce((s, x) => s + x.premios_listos, 0)
  if (listos) return `🎁 ${listos === 1 ? 'Premio listo' : `${listos} premios listos`}`
  return `${t.sellos} de ${t.meta} sellos`
}

function Clientas({ clientas, onVer }: { clientas: ClientaClub[]; onVer: (id: string) => void }) {
  const [buscar, setBuscar] = useState('')
  const [filtro, setFiltro] = useState<'todas' | 'club' | 'premio' | 'invitar'>('todas')
  const lista = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    return clientas
      .filter((c) => !q || c.nombre.toLowerCase().includes(q) || c.telefono.includes(q))
      .filter((c) => filtro === 'todas'
        || (filtro === 'club' && c.club_desde)
        || (filtro === 'invitar' && !c.club_desde)
        || (filtro === 'premio' && c.tarjetas.some((t) => t.premios_listos > 0)))
      .sort((a, b) => {
        const pa = a.tarjetas.some((t) => t.premios_listos) ? 0 : 1
        const pb = b.tarjetas.some((t) => t.premios_listos) ? 0 : 1
        return pa - pb || a.nombre.localeCompare(b.nombre)
      })
  }, [clientas, buscar, filtro])

  if (clientas.length === 0) {
    return <div className="card empty">Los clientes aparecen aquí cuando les agendas su primera cita.</div>
  }
  return (
    <>
      <input className="input" type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      <div className="chips" role="group" aria-label="Filtrar">
        {([['todas', 'Todas'], ['premio', 'Premio listo'], ['club', 'En el Club'], ['invitar', 'Por invitar']] as const).map(([v, l]) => (
          <button key={v} type="button" className="chip" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>{l}</button>
        ))}
      </div>
      <div className="card list">
        {lista.map((c) => (
          <button key={c.id} type="button" className="row club-row" onClick={() => onVer(c.id)}>
            <span className="inicial" data-club={!!c.club_desde || undefined}>{c.nombre.trim().charAt(0).toUpperCase()}</span>
            <span className="row-main">
              <span className="row-title">{c.nombre}</span>
              <span className="row-sub">{resumen(c)}</span>
            </span>
            {c.club_desde && c.tarjetas[0] && <Sellitos t={c.tarjetas[0]} />}
            <Icon name="next" size={18} />
          </button>
        ))}
        {lista.length === 0 && <div className="empty">Nadie coincide con la búsqueda.</div>}
      </div>
    </>
  )
}

function ClientaSheet({ c, onClose, recargar, onMensaje, onPersonal }: {
  c: ClientaClub; onClose: () => void; recargar: () => Promise<void>; onMensaje: () => void; onPersonal: () => void
}) {
  const { db } = useStore()
  const ui = useUI()
  const aj = db.ajustes
  const [ocupado, setOcupado] = useState(false)

  const hacer = async (fn: () => Promise<unknown>, ok: string) => {
    setOcupado(true)
    try {
      await fn()
      await recargar()
      ui.avisar(ok)
    } catch (e) {
      ui.avisar('No se pudo: ' + (e as Error).message)
    }
    setOcupado(false)
  }

  const invitar = enlaceMensaje(c.telefono, textoInvitacion(c, aj), { ...aj, canal: 'whatsapp' })

  return (
    <Sheet title={c.nombre} onClose={onClose}>
      <div className="club-estado">
        <span className="tag">{c.club_desde ? `En el Club desde ${new Date(c.club_desde).toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Aún no entra al Club'}</span>
        {c.club_desde && <span className="tag">{c.con_avisos ? '🔔 Avisos activos' : '🔕 Sin avisos'}</span>}
        {c.cumpleanos && <span className="tag">🎂 {new Date(c.cumpleanos + 'T12:00').toLocaleDateString('es-NI', { day: 'numeric', month: 'long' })}</span>}
      </div>

      {c.tarjetas.length === 0 && <div className="card empty">No hay una tarjeta activa. Créala en la pestaña Tarjetas.</div>}

      {c.tarjetas.map((t) => (
        <div key={t.programa_id} className="card card-pad club-tarjeta">
          <div className="section-head">
            <span className="section-title">{t.programa}{t.personal ? ' · personal' : ''}{t.servicio && t.servicio !== 'todos' ? ` · ${t.servicio}` : ''}</span>
            <span className="note">{t.sellos} de {t.meta}</span>
          </div>
          <div className="sellos-grande" role="img" aria-label={`${t.sellos} de ${t.meta} sellos`}>
            {Array.from({ length: t.meta }, (_, i) => <i key={i} data-lleno={i < t.sellos || undefined}>{i < t.sellos ? '💅' : i + 1}</i>)}
          </div>
          <span className="note">Premio: <b style={{ color: 'var(--ink)' }}>{t.premio}</b>{t.canjeados ? ` · ya canjeó ${t.canjeados}` : ''}</span>
          {t.premios_listos > 0 && (
            <ConfirmButton className="btn btn-primary btn-block" confirmar="¿Entregaste el premio?"
              onConfirm={() => void hacer(() => canjear(c.id, t.programa_id), 'Premio entregado 🎁')}>
              🎁 Entregar premio{t.premios_listos > 1 ? ` (${t.premios_listos})` : ''}
            </ConfirmButton>
          )}
          <div className="grid-2">
            <button type="button" className="btn" disabled={ocupado} onClick={() => void hacer(() => selloManual(c.id, t.programa_id, -1), 'Sello quitado')}>− Quitar sello</button>
            <button type="button" className="btn" disabled={ocupado} onClick={() => void hacer(() => selloManual(c.id, t.programa_id, 1), 'Sello sumado 💅')}>+ Sumar sello</button>
          </div>
        </div>
      ))}
      <p className="note">Los sellos se suman solos al marcar la cita como «Atendida». Estos botones son para ajustes a mano, como pasar una tarjeta de papel. «Quitar» solo quita sellos puestos a mano.</p>

      <EnlaceMensaje url={invitar} className="btn btn-block" sinNumero={() => ui.avisar('Este cliente no tiene número guardado.')}>
        <Icon name="chat" size={17} /> {c.club_desde ? 'Reenviar su enlace del Club' : 'Invitar al Club por WhatsApp'}
      </EnlaceMensaje>
      {c.club_desde && <button type="button" className="btn btn-block" onClick={onMensaje}><Icon name="bell" size={17} /> Enviarle un mensaje</button>}
      <button type="button" className="btn btn-block" onClick={onPersonal}><Icon name="gift" size={17} /> Tarjeta especial personal</button>
    </Sheet>
  )
}

// ——— Tarjetas (programas) ———

const ETIQUETA_SERVICIO = { todos: 'Todos los servicios', manicura: 'Solo manicura', pedicura: 'Solo pedicura' }

function textoPrograma(p: Programa) {
  const partes = [`${p.sellos_meta} sellos → ${p.premio || 'sin premio'}`, ETIQUETA_SERVICIO[p.servicio ?? 'todos']]
  if (p.desde || p.hasta) partes.push([p.desde && `desde ${fechaCorta(p.desde)}`, p.hasta && `hasta ${fechaCorta(p.hasta)}`].filter(Boolean).join(' '))
  if (p.alcance === 'personal') partes.push(p.reemplaza_general ? 'reemplaza la de siempre' : 'se suma a la de siempre')
  return partes.join(' · ')
}
const fechaCorta = (d: string) => new Date(d + 'T12:00').toLocaleDateString('es-NI', { day: 'numeric', month: 'short' })

function Programas({ programas, clientas, onEditar, onNuevo }: {
  programas: Programa[]; clientas: ClientaClub[]; onEditar: (p: Programa) => void; onNuevo: () => void
}) {
  const nombre = (id: string | null) => clientas.find((c) => c.id === id)?.nombre ?? 'Cliente'
  const generales = programas.filter((p) => p.alcance === 'general')
  const personales = programas.filter((p) => p.alcance === 'personal')
  const fila = (p: Programa, titulo: string) => (
    <button key={p.id} type="button" className="row mensaje-row" onClick={() => onEditar(p)}>
      <span className="row-main">
        <span className="row-title">{titulo}</span>
        <span className="row-sub">{textoPrograma(p)}</span>
      </span>
      <span className={p.activo ? 'pill' : 'tag'}>{p.activo ? 'Activa' : 'Pausada'}</span>
    </button>
  )
  return (
    <>
      <section className="club-seccion">
        <div className="section-head">
          <h2 className="section-title">Para todas</h2>
          <button type="button" className="btn btn-ghost" onClick={onNuevo}><Icon name="plus" size={16} /> Nueva</button>
        </div>
        {generales.length ? <div className="card list">{generales.map((p) => fila(p, p.nombre))}</div>
          : <div className="card empty">Aún no hay tarjeta. Crea la «Tarjeta de siempre» y, si quieres, campañas con fecha (por ejemplo, «Diciembre mágico»).</div>}
        <p className="note">Si hay varias activas, el cliente junta sellos en todas a la vez.</p>
      </section>
      <section className="club-seccion">
        <h2 className="section-title">Especiales para un cliente</h2>
        {personales.length ? <div className="card list">{personales.map((p) => fila(p, `${nombre(p.clienta_id)} · ${p.nombre}`))}</div>
          : <div className="card empty">Se crean desde la ficha de cada cliente, en la pestaña Clientes.</div>}
      </section>
    </>
  )
}

function Contador({ label, value, min, max, onChange, sufijo }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; sufijo?: string }) {
  return (
    <div className="row contador">
      <span className="row-main"><span className="row-title">{label}</span></span>
      <button type="button" className="icon-btn small" aria-label={`Menos: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <span className="contador-n" aria-live="polite">{value}{sufijo}</span>
      <button type="button" className="icon-btn small" aria-label={`Más: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
}

function ProgramaSheet({ p, clientas, onClose, onGuardado }: {
  p: Programa; clientas: ClientaClub[]; onClose: () => void; onGuardado: (texto: string) => Promise<void>
}) {
  const [f, setF] = useState<Programa>(p)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const set = (c: Partial<Programa>) => setF((x) => ({ ...x, ...c }))
  const existe = !!p.creado_en
  const ella = clientas.find((c) => c.id === f.clienta_id)

  const guardar = async () => {
    if (!f.nombre.trim()) return setError('Ponle un nombre a la tarjeta.')
    if (!f.premio.trim()) return setError('Escribe el premio.')
    if (f.desde && f.hasta && f.hasta < f.desde) return setError('La fecha final va después de la inicial.')
    setGuardando(true)
    try {
      await guardarPrograma({ ...f, nombre: f.nombre.trim(), premio: f.premio.trim() })
      await onGuardado(existe ? 'Tarjeta guardada' : 'Tarjeta creada ✨')
    } catch (e) {
      setError('No se pudo guardar: ' + (e as Error).message)
      setGuardando(false)
    }
  }

  return (
    <Sheet title={existe ? 'Editar tarjeta' : f.alcance === 'personal' ? `Tarjeta para ${ella?.nombre.split(' ')[0] ?? 'el cliente'}` : 'Nueva tarjeta'} onClose={onClose}
      footer={<button type="button" className="btn btn-primary btn-block" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</button>}>
      <div className="field">
        <label className="label" htmlFor="pr-nombre">Nombre</label>
        <input id="pr-nombre" className="input" value={f.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Tarjeta de siempre" />
      </div>
      <div className="field">
        <label className="label" htmlFor="pr-premio">Premio</label>
        <input id="pr-premio" className="input" value={f.premio} onChange={(e) => set({ premio: e.target.value })} placeholder="Manicura en gel gratis" />
      </div>
      <div className="field">
        <span className="label">Servicio que suma sellos</span>
        <Segmented label="Servicio que suma sellos" value={f.servicio ?? 'todos'} onChange={(v) => set({ servicio: v })}
          options={[{ value: 'todos', label: 'Todos' }, { value: 'manicura', label: 'Manicura' }, { value: 'pedicura', label: 'Pedicura' }]} />
        <span className="note">{f.servicio === 'manicura' ? 'Suma con citas de manicura, y de mani y pedi.' : f.servicio === 'pedicura' ? 'Suma con citas de pedicura, y de mani y pedi.' : 'Suma con cualquier cita atendida.'}</span>
      </div>
      <div className="card list">
        <Contador label="Sellos para el premio" value={f.sellos_meta} min={1} max={30} onChange={(n) => set({ sellos_meta: n })} />
        <Contador label="Sellos por cita" value={f.sellos_por_cita} min={0} max={5} onChange={(n) => set({ sellos_por_cita: n })} />
        {(f.servicio ?? 'todos') === 'todos' && (
          <Contador label="Cita de mani y pedi" value={f.sellos_por_ambas} min={0} max={5} onChange={(n) => set({ sellos_por_ambas: n })} />
        )}
      </div>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="pr-desde">Desde (opcional)</label>
          <input id="pr-desde" className="input" type="date" value={f.desde ?? ''} onChange={(e) => set({ desde: e.target.value || null })} />
        </div>
        <div className="field">
          <label className="label" htmlFor="pr-hasta">Hasta (opcional)</label>
          <input id="pr-hasta" className="input" type="date" value={f.hasta ?? ''} onChange={(e) => set({ hasta: e.target.value || null })} />
        </div>
      </div>
      <p className="note">Sin fechas, la tarjeta no vence. Con fechas, solo suma sellos en ese periodo (ideal para campañas).</p>
      <div className="card list">
        <div className="row">
          <span className="row-main"><span className="row-title">Activa</span></span>
          <Switch label="Activa" checked={f.activo} onChange={(v) => set({ activo: v })} />
        </div>
        {f.alcance === 'personal' && (
          <div className="row">
            <span className="row-main"><span className="row-title">Reemplaza la de siempre</span></span>
            <Switch label="Reemplaza la tarjeta de siempre" checked={f.reemplaza_general} onChange={(v) => set({ reemplaza_general: v })} />
          </div>
        )}
      </div>
      {f.alcance === 'personal' && <p className="note">{f.reemplaza_general ? 'Mientras esté activa, solo junta sellos en esta tarjeta.' : 'Junta sellos en esta y también en la de siempre.'}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {existe && (
        <ConfirmButton className="btn btn-danger btn-block" confirmar="¿Borrar la tarjeta y sus sellos?"
          onConfirm={async () => {
            try { await borrarPrograma(p.id); await onGuardado('Tarjeta borrada') } catch (e) { setError((e as Error).message) }
          }}>
          Borrar tarjeta
        </ConfirmButton>
      )}
      {existe && <p className="note">Si solo quieres detenerla, apaga «Activa»: así se guardan los sellos.</p>}
    </Sheet>
  )
}

// ——— Mensajes ———

const ETIQUETA_AUDIENCIA: Record<string, string> = {
  todas: 'Para todas', cumpleaneras: 'Cumpleañeras', inactivas: 'Sin venir hace 2 meses', individual: 'Elegidas',
}

function Mensajes({ mensajes, onNuevo }: { mensajes: MensajeEnviado[]; onNuevo: () => void }) {
  return (
    <>
      <button type="button" className="btn btn-primary btn-block" onClick={onNuevo}><Icon name="bell" size={17} /> Nueva promoción</button>
      <p className="note">Les llega como notificación a quienes activaron los avisos y queda en el buzón de su tarjeta. Los avisos de cada sello y del premio listo salen solos.</p>
      {mensajes.length === 0 ? <div className="card empty">Aún no has enviado mensajes.</div> : (
        <div className="card list">
          {mensajes.map((m) => (
            <div key={m.id} className="row mensaje-row">
              <span className="row-main">
                <span className="row-title">{m.titulo}</span>
                <span className="row-sub">{mayus(new Date(m.enviar_en).toLocaleDateString('es-NI', { weekday: 'short', day: 'numeric', month: 'short' }))} · {ETIQUETA_AUDIENCIA[m.audiencia] ?? m.audiencia}</span>
                <span className="row-sub">{m.total} {m.total === 1 ? 'cliente' : 'clientes'} · {m.con_push} con notificación · {m.leidos} {m.leidos === 1 ? 'lo leyó' : 'lo leyeron'}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function PromoSheet({ clientas, para, onClose, onEnviado }: {
  clientas: ClientaClub[]; para?: string[]; onClose: () => void; onEnviado: (texto: string) => Promise<void>
}) {
  const [audiencia, setAudiencia] = useState<Audiencia>(para ? 'individual' : 'todas')
  const [elegidas, setElegidas] = useState<string[]>(para ?? [])
  const [titulo, setTitulo] = useState('')
  const [cuerpo, setCuerpo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const miembros = clientas.filter((c) => c.club_desde)
  const destino = destinatarias(clientas, audiencia, elegidas)

  const enviar = async () => {
    if (!titulo.trim()) return setError('Escribe un título.')
    if (destino.length === 0) return setError('Nadie recibe este mensaje con esa selección.')
    setEnviando(true)
    try {
      const r = await enviarMensaje(titulo.trim(), cuerpo.trim(), audiencia, destino.map((c) => c.id))
      const total = destino.length
      await onEnviado(r.errorPush
        ? `Guardado en ${total} ${total === 1 ? 'buzón' : 'buzones'}. Las notificaciones no salieron; revisa la señal.`
        : `Enviado a ${total}: ${r.enviados} con notificación${r.sin_avisos ? `, ${r.sin_avisos} lo verán en su buzón` : ''}.`)
    } catch (e) {
      setError('No se pudo enviar: ' + (e as Error).message)
      setEnviando(false)
    }
  }

  const opciones: { v: Audiencia; l: string }[] = [
    { v: 'todas', l: 'Todas' }, { v: 'cumpleaneras', l: 'Cumpleañeras del mes' }, { v: 'inactivas', l: 'Sin venir hace 2 meses' }, { v: 'individual', l: 'Elegir' },
  ]

  return (
    <Sheet title="Nueva promoción" onClose={onClose} full
      footer={<button type="button" className="btn btn-primary btn-block" disabled={enviando} onClick={enviar}>{enviando ? 'Enviando…' : `Enviar a ${destino.length} ${destino.length === 1 ? 'cliente' : 'clientes'}`}</button>}>
      <span className="label">Para quién</span>
      <div className="chips" role="group" aria-label="Para quién">
        {opciones.map((o) => <button key={o.v} type="button" className="chip" aria-pressed={audiencia === o.v} onClick={() => setAudiencia(o.v)}>{o.l}</button>)}
      </div>
      {audiencia !== 'individual' && <p className="note">{audiencia === 'todas' ? 'Clientes del Club que aceptaron promociones.' : audiencia === 'cumpleaneras' ? 'Clientes del Club que cumplen años este mes.' : 'Clientes del Club sin cita atendida en los últimos 60 días.'}</p>}
      {audiencia === 'individual' && (
        miembros.length === 0 ? <div className="card empty">Todavía ningún cliente entró al Club.</div> : (
          <div className="card list lista-elegir">
            {miembros.map((c) => {
              const on = elegidas.includes(c.id)
              return (
                <button key={c.id} type="button" className="row check-row" aria-pressed={on}
                  onClick={() => setElegidas((x) => on ? x.filter((i) => i !== c.id) : [...x, c.id])}>
                  <span className="box">{on && <Icon name="check" size={14} stroke={2.6} />}</span>
                  <span className="row-main"><span className="row-title">{c.nombre}</span></span>
                  {c.con_avisos && <span aria-label="Avisos activos">🔔</span>}
                </button>
              )
            })}
          </div>
        )
      )}
      <div className="field">
        <label className="label" htmlFor="pm-titulo">Título</label>
        <input id="pm-titulo" className="input" maxLength={60} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Tu mes de cumpleaños trae regalo 🎂" />
      </div>
      <div className="field">
        <label className="label" htmlFor="pm-cuerpo">Mensaje</label>
        <textarea id="pm-cuerpo" className="input" rows={3} maxLength={300} value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} placeholder="20% de descuento en cualquier pedicura durante tu mes. Muestra este mensaje al llegar." />
      </div>
      <span className="label">Así le llega</span>
      <div className="aviso-preview" aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" />
        <span className="row-main">
          <span className="aviso-app">{'Club'} · ahora</span>
          <b>{titulo || 'Título del mensaje'}</b>
          <span>{cuerpo || 'Texto del mensaje'}</span>
        </span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </Sheet>
  )
}
