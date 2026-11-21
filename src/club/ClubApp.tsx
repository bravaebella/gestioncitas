import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import monograma from '../assets/logo/monograma.webp'
import pavo from '../assets/logo/pavo-cola.webp'
import completo from '../assets/logo/completo.webp'
import {
  activarAvisos, EnlaceInvalido, entrar, esInstalada, leerToken, marcarLeido, pushDisponible, registrar, registrarSW,
  type DatosClub, type MensajeClub, type TarjetaClub,
} from './datos'

type Vista = 'tarjeta' | 'citas' | 'buzon'
type Estado = 'cargando' | 'listo' | 'invalido' | 'sin_conexion'

const TIPO = { manicura: 'Manicura', pedicura: 'Pedicura', ambas: 'Manicura y pedicura' }
const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? ''
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

export function ClubApp() {
  const token = useMemo(leerToken, [])
  const [datos, setDatos] = useState<DatosClub | null>(null)
  const [estado, setEstado] = useState<Estado>('cargando')
  const [vista, setVista] = useState<Vista>(() => {
    const v = new URLSearchParams(location.search).get('ver')
    return v === 'buzon' ? 'buzon' : 'tarjeta'
  })
  const [instalar, setInstalar] = useState(false)

  const cargar = useCallback(async () => {
    if (!token) { setEstado('invalido'); return }
    try {
      setDatos(await entrar(token))
      setEstado('listo')
    } catch (e) {
      setEstado(e instanceof EnlaceInvalido ? 'invalido' : 'sin_conexion')
    }
  }, [token])

  useEffect(() => {
    void cargar()
    void registrarSW().catch(() => {})
    const volver = () => document.visibilityState === 'visible' && void cargar()
    document.addEventListener('visibilitychange', volver)
    return () => document.removeEventListener('visibilitychange', volver)
  }, [cargar])

  // Si ya dio permiso antes, se renueva la suscripción en silencio.
  useEffect(() => {
    if (token && datos?.clienta.club_desde && esInstalada() && pushDisponible() && Notification.permission === 'granted') {
      void activarAvisos(token, false).catch(() => {})
    }
  }, [token, datos?.clienta.club_desde])

  if (estado === 'cargando') return <Centro><img className="c-logo-pulso" src={monograma} alt="Cargando tu tarjeta" /></Centro>
  if (estado === 'invalido') {
    return (
      <Centro>
        <img className="c-logo" src={completo} alt="Brava e' Bella" />
        <p className="c-texto">Este enlace no es válido. Pídele a tu manicurista que te lo envíe de nuevo por WhatsApp.</p>
      </Centro>
    )
  }
  if (estado === 'sin_conexion' || !datos || !token) {
    return (
      <Centro>
        <img className="c-logo" src={completo} alt="Brava e' Bella" />
        <p className="c-texto">No hay conexión. Revisa la señal e intenta de nuevo.</p>
        <button type="button" className="c-btn c-btn-oro" onClick={() => { setEstado('cargando'); void cargar() }}>Reintentar</button>
      </Centro>
    )
  }

  if (!datos.clienta.club_desde) {
    return <Registro datos={datos} onListo={(d) => { setDatos(d); if (!esInstalada()) setInstalar(true) }} token={token} />
  }
  if (instalar) return <Instalar token={token} onListo={() => setInstalar(false)} />

  const sinLeer = datos.mensajes.filter((m) => !m.leido).length
  return (
    <div className="c-app">
      <main className="c-pantalla">
        {vista === 'tarjeta' && <Tarjeta datos={datos} token={token} sinLeer={sinLeer} onBuzon={() => setVista('buzon')} onInstalar={() => setInstalar(true)} />}
        {vista === 'citas' && <Citas datos={datos} />}
        {vista === 'buzon' && <Buzon datos={datos} token={token} onLeidos={(ids) => setDatos({ ...datos, mensajes: datos.mensajes.map((m) => ids.includes(m.id) ? { ...m, leido: true } : m) })} />}
      </main>
      <nav className="c-nav" aria-label="Secciones del Club">
        <BotonNav activo={vista === 'tarjeta'} onClick={() => setVista('tarjeta')} icono={ICONOS.tarjeta}>Tarjeta</BotonNav>
        <BotonNav activo={vista === 'citas'} onClick={() => setVista('citas')} icono={ICONOS.citas}>Mis citas</BotonNav>
        <BotonNav activo={vista === 'buzon'} onClick={() => setVista('buzon')} icono={ICONOS.buzon} badge={sinLeer}>Buzón</BotonNav>
      </nav>
    </div>
  )
}

// ——— piezas ———

const ICONOS = {
  tarjeta: <><rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="8.5" cy="12" r="1.5" /><circle cx="13" cy="12" r="1.5" /><path d="M17 12h.5" /></>,
  citas: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  buzon: <><path d="M4 6h16v12H4z" /><path d="M4 7l8 6 8-6" /></>,
  campana: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  regalo: <path d="M20 12v8H4v-8M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z" />,
  compartir: <><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>,
}

function Svg({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
}

function BotonNav({ activo, onClick, icono, children, badge }: { activo: boolean; onClick: () => void; icono: ReactNode; children: ReactNode; badge?: number }) {
  return (
    <button type="button" className="c-nav-btn" aria-current={activo ? 'page' : undefined} onClick={onClick}>
      <span className="c-nav-icono"><Svg>{icono}</Svg>{badge ? <span className="c-badge">{badge}</span> : null}</span>
      <span>{children}</span>
    </button>
  )
}

function Centro({ children }: { children: ReactNode }) {
  return <main className="c-centro">{children}</main>
}

function Sello({ lleno, n }: { lleno: boolean; n: number }) {
  if (!lleno) return <span className="c-sello c-sello-vacio">{n}</span>
  return (
    <svg className="c-sello" viewBox="0 0 40 40" aria-hidden="true">
      <defs><radialGradient id={`dg${n}`} cx="50%" cy="40%" r="60%"><stop offset="0" stopColor="#f3dcae" /><stop offset="1" stopColor="#b8945e" /></radialGradient></defs>
      <circle cx="20" cy="20" r="18.5" fill="#1f1719" stroke={`url(#dg${n})`} strokeWidth="1.6" />
      <ellipse cx="20" cy="21" rx="8.5" ry="11.5" fill="#e8a9b4" />
      <ellipse cx="20" cy="22" rx="5.4" ry="7.6" fill={`url(#dg${n})`} />
      <ellipse cx="20" cy="23.2" rx="2.6" ry="3.6" fill="#3a1f27" />
    </svg>
  )
}

function enlaceWhatsApp(d: DatosClub, texto: string) {
  const dig = (d.estudio.whatsapp ?? '').replace(/\D/g, '')
  if (!dig) return ''
  const num = dig.length <= 8 ? (d.estudio.telefono_pais || '505') + dig : dig
  const movil = /iphone|ipad|ipod|android/i.test(navigator.userAgent)
  return movil && esInstalada()
    ? `whatsapp://send?phone=${num}&text=${encodeURIComponent(texto)}`
    : `https://wa.me/${num}?text=${encodeURIComponent(texto)}`
}

// ——— registro ———

function Registro({ datos, token, onListo }: { datos: DatosClub; token: string; onListo: (d: DatosClub) => void }) {
  const [nombre, setNombre] = useState(datos.clienta.nombre)
  const [cumple, setCumple] = useState(datos.clienta.cumpleanos ?? '')
  const [acepta, setAcepta] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const club = datos.estudio.club || "Club Brava e' Bella"

  const unirme = async (e: FormEvent) => {
    e.preventDefault()
    if (!nombre.trim()) return setError('Escribe tu nombre.')
    setEnviando(true)
    try {
      onListo(await registrar(token, nombre.trim(), cumple || null, acepta))
    } catch {
      setError('No se pudo completar. Revisa la señal e intenta de nuevo.')
      setEnviando(false)
    }
  }

  return (
    <main className="c-pantalla c-registro">
      <img className="c-logo" src={completo} alt="Brava e' Bella Nail's Studio" />
      <h1 className="c-titulo">Hola, {primerNombre(datos.clienta.nombre)}</h1>
      <p className="c-texto">Te invitamos al {club}. Junta sellos en cada cita y recibe premios y promociones solo para ti.</p>
      <form className="c-form" onSubmit={unirme} noValidate>
        <label className="c-campo">
          <span>Tu nombre</span>
          <input className="c-input" value={nombre} autoComplete="name" onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="c-campo">
          <span>Tu cumpleaños (opcional, para tu regalo del mes)</span>
          <input className="c-input" type="date" value={cumple} onChange={(e) => setCumple(e.target.value)} />
        </label>
        <label className="c-check">
          <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
          <span>Quiero recibir promociones y novedades</span>
        </label>
        {error && <p className="c-error" role="alert">{error}</p>}
        <button type="submit" className="c-btn c-btn-oro" disabled={enviando}>{enviando ? 'Un momento…' : 'Unirme al Club'}</button>
        <p className="c-nota">Sin contraseñas: este enlace es tu acceso personal.</p>
      </form>
    </main>
  )
}

// ——— instalar y activar avisos ———

function Instalar({ token, onListo }: { token: string; onListo: () => void }) {
  const instalada = esInstalada()
  const [avisos, setAvisos] = useState<'listo' | 'no' | null>(null)
  const ios = esIOS()

  const activar = async () => {
    try {
      setAvisos((await activarAvisos(token, true)) ? 'listo' : 'no')
    } catch {
      setAvisos('no')
    }
  }

  return (
    <main className="c-pantalla c-instalar">
      <span className="c-etiqueta">{instalada ? 'Último paso' : 'Paso final'}</span>
      <h1 className="c-titulo">{instalada ? 'Activa tus avisos' : 'Llévate tu tarjeta en el teléfono'}</h1>
      {!instalada && (
        <>
          <p className="c-texto">Así la tienes siempre a mano y te llegan tus avisos.</p>
          {ios ? (
            <ol className="c-pasos">
              <li><span><b>Toca Compartir</b> en Safari <span className="c-ico-linea"><Svg size={18}>{ICONOS.compartir}</Svg></span></span><small>El cuadrito con la flecha, abajo en el centro</small></li>
              <li><b>Elige «Agregar a inicio»</b><small>Baja un poco en la lista si no lo ves</small></li>
              <li><b>Ábrela desde su ícono</b><small>Aparece en tu pantalla de inicio como «Club Brava»</small></li>
            </ol>
          ) : (
            <ol className="c-pasos">
              <li><span><b>Abre el menú</b> del navegador (⋮)</span><small>Arriba a la derecha en Chrome</small></li>
              <li><b>Elige «Instalar app» o «Agregar a pantalla principal»</b></li>
              <li><b>Ábrela desde su ícono</b></li>
            </ol>
          )}
          {ios && <p className="c-nota">En iPhone los avisos solo funcionan desde el ícono en tu pantalla de inicio.</p>}
        </>
      )}
      {(instalada || !ios) && pushDisponible() && (
        <div className="c-caja">
          <b>Activa tus avisos</b>
          <span>Te avisamos de cada sello, premio y promoción, y te recordamos tus citas.</span>
          {avisos === 'listo' ? <span className="c-ok">✓ Avisos activados</span>
            : <button type="button" className="c-btn c-btn-oro" onClick={activar}>Activar notificaciones</button>}
          {avisos === 'no' && <span className="c-nota">No se activaron. Puedes permitirlos en Ajustes del teléfono → Notificaciones → Club Brava.</span>}
        </div>
      )}
      <button type="button" className="c-btn c-btn-linea" onClick={onListo}>{avisos === 'listo' ? 'Ver mi tarjeta' : 'Ahora no, ver mi tarjeta'}</button>
    </main>
  )
}

// ——— tarjeta ———

function Tarjeta({ datos, token, sinLeer, onBuzon, onInstalar }: { datos: DatosClub; token: string; sinLeer: number; onBuzon: () => void; onInstalar: () => void }) {
  const [principal, ...otras] = datos.tarjetas
  const premios = datos.tarjetas.filter((t) => t.premios_listos > 0)
  const proxima = datos.proximas[0]
  const [avisos, setAvisos] = useState(() => pushDisponible() && Notification.permission === 'granted')

  return (
    <>
      <header className="c-cabeza">
        <div>
          <span className="c-sub">{datos.estudio.club || "Club Brava e' Bella"}</span>
          <h1 className="c-titulo">Hola, {primerNombre(datos.clienta.nombre)}</h1>
        </div>
        <button type="button" className="c-redondo" aria-label={sinLeer ? `Buzón, ${sinLeer} mensajes nuevos` : 'Buzón'} onClick={onBuzon}>
          <Svg size={20}>{ICONOS.campana}</Svg>
          {sinLeer > 0 && <span className="c-badge">{sinLeer}</span>}
        </button>
      </header>

      {premios.map((t) => <Premio key={t.programa} t={t} datos={datos} />)}

      {principal ? <TarjetaGrande t={principal} /> : (
        <div className="c-caja"><b>Tu tarjeta está por llegar</b><span>El estudio todavía no ha activado la tarjeta de sellos.</span></div>
      )}

      {otras.map((t) => (
        <div key={t.programa} className="c-campana">
          <span className="c-campana-ico"><Svg size={20}>{ICONOS.regalo}</Svg></span>
          <span className="c-campana-txt">
            <b>{t.programa}{t.personal ? ' · solo para ti' : ''}</b>
            <span>{t.sellos} de {t.meta} sellos · {t.premio}{t.hasta ? ` · hasta el ${new Date(t.hasta + 'T12:00').toLocaleDateString('es-NI', { day: 'numeric', month: 'short' })}` : ''}</span>
          </span>
        </div>
      ))}

      {!avisos && (
        esInstalada() && pushDisponible() ? (
          <button type="button" className="c-caja c-caja-boton" onClick={async () => setAvisos(await activarAvisos(token, true).catch(() => false))}>
            <b>🔔 Activa tus avisos</b><span>Para enterarte de cada sello, premio y promoción.</span>
          </button>
        ) : !esInstalada() ? (
          <button type="button" className="c-caja c-caja-boton" onClick={onInstalar}>
            <b>📲 Llévate tu tarjeta en el teléfono</b><span>Agrégala a tu pantalla de inicio y recibe tus avisos.</span>
          </button>
        ) : null
      )}

      {proxima && (
        <section className="c-seccion">
          <span className="c-sub">Tu próxima cita</span>
          <CitaFila c={proxima} />
        </section>
      )}
    </>
  )
}

function TarjetaGrande({ t }: { t: TarjetaClub }) {
  const faltan = Math.max(0, t.meta - t.sellos)
  return (
    <section className="c-wallet" aria-label={`${t.programa}: ${t.sellos} de ${t.meta} sellos`}>
      <img className="c-wallet-pavo" src={pavo} alt="" aria-hidden="true" />
      <div className="c-wallet-top">
        <img src={monograma} alt="Brava e' Bella" className="c-wallet-logo" />
        <div className="c-wallet-meta">
          <span className="c-wallet-tipo">Tarjeta de sellos</span>
          <span>{t.personal ? 'Solo para ti' : `Tarjeta n.º ${t.completadas + 1}`}</span>
        </div>
      </div>
      <div className="c-sellos" role="img" aria-label={`${t.sellos} de ${t.meta} sellos`}>
        {Array.from({ length: t.meta }, (_, i) => <Sello key={i} n={i + 1} lleno={i < t.sellos} />)}
      </div>
      <div className="c-barra"><i style={{ width: `${Math.round((t.sellos / t.meta) * 100)}%` }} /></div>
      <div className="c-wallet-pie">
        <b>{t.sellos} de {t.meta} sellos</b>
        <span className="c-oro">{faltan ? `Te faltan ${faltan}` : '¡Completa!'}</span>
      </div>
      <span className="c-wallet-premio">Premio: <b>{t.premio}</b></span>
    </section>
  )
}

function Premio({ t, datos }: { t: TarjetaClub; datos: DatosClub }) {
  const texto = `Hola 💅 Soy ${primerNombre(datos.clienta.nombre)}. Quiero agendar mi cita para usar mi premio: ${t.premio} 🎁`
  const url = enlaceWhatsApp(datos, texto)
  return (
    <section className="c-premio" aria-label="Premio listo">
      <span className="c-etiqueta">Tarjeta completa{t.premios_listos > 1 ? ` · ${t.premios_listos} premios` : ''}</span>
      <h2 className="c-titulo">¡Tu premio está listo!</h2>
      <span className="c-sub">Te ganaste</span>
      <b className="c-premio-nombre">{t.premio}</b>
      <p className="c-nota">Muéstrale esta pantalla a tu manicurista en tu próxima cita. El premio se marca como usado desde el estudio.</p>
      {url ? <a className="c-btn c-btn-oro" href={url} target={url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">Agendar mi cita</a>
        : <p className="c-nota">Escríbele a tu manicurista para agendar tu cita.</p>}
    </section>
  )
}

// ——— citas ———

function CitaFila({ c }: { c: DatosClub['proximas'][number] | DatosClub['historial'][number] }) {
  const d = new Date(c.inicio)
  const trat = 'tratamientos' in c && c.tratamientos?.length ? c.tratamientos.join(', ') : null
  return (
    <div className="c-cita">
      <div className="c-cita-dia">
        <span>{d.toLocaleDateString('es-NI', { weekday: 'short' }).replace('.', '').toUpperCase()}</span>
        <b>{d.getDate()}</b>
      </div>
      <div className="c-cita-txt">
        <b>{d.toLocaleTimeString('es-NI', { hour: 'numeric', minute: '2-digit' }).replace('a. m.', 'am').replace('p. m.', 'pm')} · {TIPO[c.tipo]}</b>
        <span>{trat ?? d.toLocaleDateString('es-NI', { month: 'long', year: 'numeric' })}</span>
      </div>
    </div>
  )
}

function Citas({ datos }: { datos: DatosClub }) {
  const url = enlaceWhatsApp(datos, `Hola 💅 Soy ${primerNombre(datos.clienta.nombre)}. Quiero agendar una cita.`)
  return (
    <>
      <header className="c-cabeza"><h1 className="c-titulo">Mis citas</h1></header>
      <section className="c-seccion">
        <span className="c-sub">Próximas</span>
        {datos.proximas.length ? datos.proximas.map((c) => <CitaFila key={c.inicio} c={c} />)
          : <div className="c-caja"><span>No tienes citas agendadas.</span></div>}
        {url && <a className="c-btn c-btn-linea" href={url} target={url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">Pedir una cita por WhatsApp</a>}
      </section>
      {datos.historial.length > 0 && (
        <section className="c-seccion">
          <span className="c-sub">Tus últimas visitas</span>
          {datos.historial.map((c) => <CitaFila key={c.inicio} c={c} />)}
        </section>
      )}
    </>
  )
}

// ——— buzón ———

const ICONO_MENSAJE: Record<MensajeClub['tipo'], string> = { promo: '✨', sello: '💅', premio: '🎁', recordatorio: '⏰', aviso: '📣' }

function Buzon({ datos, token, onLeidos }: { datos: DatosClub; token: string; onLeidos: (ids: string[]) => void }) {
  const [nuevos] = useState(() => new Set(datos.mensajes.filter((m) => !m.leido).map((m) => m.id)))
  useEffect(() => {
    const ids = [...nuevos]
    if (!ids.length) return
    void Promise.all(ids.map((id) => marcarLeido(token, id))).then(() => onLeidos(ids)).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <>
      <header className="c-cabeza">
        <div>
          <h1 className="c-titulo">Buzón</h1>
          <span className="c-sub">{nuevos.size ? `${nuevos.size} ${nuevos.size === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}` : 'Tus mensajes del estudio'}</span>
        </div>
      </header>
      {datos.mensajes.length === 0 && <div className="c-caja"><span>Aquí te llegan tus promociones, sellos y premios.</span></div>}
      {datos.mensajes.map((m) => (
        <article key={m.id} className="c-mensaje" data-nuevo={nuevos.has(m.id) || undefined}>
          <span className="c-mensaje-ico" aria-hidden="true">{ICONO_MENSAJE[m.tipo] ?? '✨'}</span>
          <div className="c-mensaje-txt">
            <b>{m.titulo}</b>
            {m.cuerpo && <span>{m.cuerpo}</span>}
            <small>{new Date(m.fecha).toLocaleDateString('es-NI', { weekday: 'long', day: 'numeric', month: 'long' })}</small>
          </div>
        </article>
      ))}
    </>
  )
}
