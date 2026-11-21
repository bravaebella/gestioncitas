// Datos del Club de la clienta. Su acceso es el enlace personal (?t=…): sin cuentas ni contraseñas.

import { createClient } from '@supabase/supabase-js'

const sb = createClient('https://fwzlkiowigpnkhjffzpr.supabase.co', 'sb_publishable_05_HblbORHoyx3iIdjLPew_QMbS6ebG', {
  db: { schema: 'brava' },
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'brava-club-auth' },
})

export const VAPID_PUBLICA = 'BC4GuKfQw6oeqiZwh1v3q5hy2JD5stpWxnuIUtJDXewsZAZsa-ocPS-G1QwlnNeFxwzoxnn1HoR_T4_JVziRzAk'

export interface TarjetaClub {
  programa: string
  premio: string
  meta: number
  personal: boolean
  hasta: string | null
  sellos: number
  premios_listos: number
  completadas: number
}

export interface MensajeClub {
  id: string
  tipo: 'promo' | 'sello' | 'premio' | 'recordatorio' | 'aviso'
  titulo: string
  cuerpo: string
  fecha: string
  leido: boolean
}

export interface DatosClub {
  clienta: { nombre: string; cumpleanos: string | null; acepta_promos: boolean; club_desde: string | null }
  estudio: { nombre: string; club: string; telefono_pais: string; whatsapp: string }
  tarjetas: TarjetaClub[]
  proximas: { inicio: string; fin: string; tipo: 'manicura' | 'pedicura' | 'ambas'; tratamientos: string[] | null }[]
  historial: { inicio: string; tipo: 'manicura' | 'pedicura' | 'ambas' }[]
  mensajes: MensajeClub[]
}

const CLAVE = 'brava-club-token'

/** El enlace trae el token; se guarda por si la app instalada se abre sin él. */
export function leerToken(): string | null {
  const t = new URLSearchParams(location.search).get('t')
  try {
    if (t) localStorage.setItem(CLAVE, t)
    return t || localStorage.getItem(CLAVE)
  } catch {
    return t
  }
}

export class EnlaceInvalido extends Error {}

const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).get('t') === 'demo'

export async function entrar(token: string): Promise<DatosClub> {
  if (DEMO) return (await import('./demo')).datosDemo()
  const { data, error } = await sb.rpc('club_entrar', { p_token: token })
  if (error) {
    if (error.message.includes('enlace_invalido')) throw new EnlaceInvalido()
    throw error
  }
  return data as DatosClub
}

export async function registrar(token: string, nombre: string, cumpleanos: string | null, acepta: boolean): Promise<DatosClub> {
  if (DEMO) return (await import('./demo')).datosDemo(true)
  const { data, error } = await sb.rpc('club_registrar', { p_token: token, p_nombre: nombre, p_cumpleanos: cumpleanos, p_acepta: acepta })
  if (error) throw error
  return data as DatosClub
}

export async function marcarLeido(token: string, id: string) {
  if (DEMO) return
  await sb.rpc('club_marcar_leido', { p_token: token, p_mensaje: id })
}

// ——— notificaciones ———

export const esInstalada = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

export const pushDisponible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function claveBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function registrarSW() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return null
  return navigator.serviceWorker.register('./sw.js', { scope: './' })
}

/** Pide permiso (solo tras un toque) y guarda la suscripción. Devuelve si quedaron activos. */
export async function activarAvisos(token: string, pedirPermiso: boolean): Promise<boolean> {
  if (!pushDisponible()) return false
  if (Notification.permission === 'denied') return false
  if (Notification.permission === 'default') {
    if (!pedirPermiso) return false
    if ((await Notification.requestPermission()) !== 'granted') return false
  }
  await registrarSW()
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(VAPID_PUBLICA) }))
  const j = sub.toJSON()
  const { error } = await sb.rpc('club_guardar_push', { p_token: token, p_endpoint: sub.endpoint, p_p256dh: j.keys?.p256dh ?? '', p_auth: j.keys?.auth ?? '' })
  if (error) throw error
  return true
}
