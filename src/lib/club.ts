// Club de fidelización, lado de la dueña: se lee y escribe directo en la nube
// (no hay copia en el teléfono: necesita señal).

import { sb, urlApp } from './supabase'
import type { Ajustes } from './types'

export interface TarjetaPanel {
  programa_id: string
  programa: string
  premio: string
  meta: number
  personal: boolean
  servicio?: Servicio
  sellos: number
  premios_listos: number
  canjeados: number
}

export interface ClientaClub {
  id: string
  nombre: string
  telefono: string
  token: string
  club_desde: string | null
  acepta_promos: boolean
  cumpleanos: string | null
  con_avisos: boolean
  ultima_cita: string | null
  tarjetas: TarjetaPanel[]
}

/** Con qué servicio suma sellos la tarjeta. */
export type Servicio = 'todos' | 'manicura' | 'pedicura'

export interface Programa {
  id: string
  nombre: string
  sellos_meta: number
  premio: string
  alcance: 'general' | 'personal'
  clienta_id: string | null
  reemplaza_general: boolean
  sellos_por_cita: number
  sellos_por_ambas: number
  servicio: Servicio
  activo: boolean
  desde: string | null
  hasta: string | null
  creado_en?: string
}

export interface MensajeEnviado {
  id: string
  tipo: string
  titulo: string
  cuerpo: string
  audiencia: string
  enviar_en: string
  total: number
  leidos: number
  con_push: number
}

export type Audiencia = 'todas' | 'cumpleaneras' | 'inactivas' | 'individual'

// Solo en desarrollo local sin acceso (VITE_SIN_ACCESO=1): datos de muestra para ver pantallas.
const DEMO = import.meta.env.DEV && import.meta.env.VITE_SIN_ACCESO === '1'

export async function leerPanel(): Promise<ClientaClub[]> {
  if (DEMO) return (await import('./clubDemo')).PANEL
  const { data, error } = await sb.rpc('club_panel')
  if (error) throw error
  return (data ?? []) as ClientaClub[]
}

export async function leerProgramas(): Promise<Programa[]> {
  if (DEMO) return (await import('./clubDemo')).PROGRAMAS
  const { data, error } = await sb.from('programas_fidelidad').select('*').order('creado_en')
  if (error) throw error
  return (data ?? []) as Programa[]
}

export async function guardarPrograma(p: Programa) {
  const { creado_en: _, ...fila } = p
  const { error } = await sb.from('programas_fidelidad').upsert(fila)
  if (error) throw error
}

export async function borrarPrograma(id: string) {
  const { error } = await sb.from('programas_fidelidad').delete().eq('id', id)
  if (error) throw error
}

export async function canjear(clienta: string, programa: string) {
  const { data, error } = await sb.rpc('club_canjear', { p_clienta: clienta, p_programa: programa })
  if (error) throw error
  return data as boolean
}

export async function selloManual(clienta: string, programa: string, cantidad: number) {
  const { error } = await sb.rpc('club_sello_manual', { p_clienta: clienta, p_programa: programa, p_cantidad: cantidad })
  if (error) throw error
}

export async function leerMensajes(): Promise<MensajeEnviado[]> {
  if (DEMO) return (await import('./clubDemo')).MENSAJES
  const { data, error } = await sb
    .from('mensajes')
    .select('id, tipo, titulo, cuerpo, audiencia, enviar_en, mensaje_clientas(leido_en, push_en)')
    .neq('audiencia', 'automatico')
    .order('enviar_en', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data ?? []).map((m) => {
    const dest = (m.mensaje_clientas ?? []) as { leido_en: string | null; push_en: string | null }[]
    return {
      id: m.id, tipo: m.tipo, titulo: m.titulo, cuerpo: m.cuerpo, audiencia: m.audiencia, enviar_en: m.enviar_en,
      total: dest.length, leidos: dest.filter((d) => d.leido_en).length, con_push: dest.filter((d) => d.push_en).length,
    }
  })
}

/** Guarda el mensaje en el buzón de cada clienta y pide el envío de las notificaciones. */
export async function enviarMensaje(titulo: string, cuerpo: string, audiencia: Audiencia, clientas: string[]) {
  const id = crypto.randomUUID()
  const { error } = await sb.from('mensajes').insert({ id, tipo: 'promo', titulo, cuerpo, audiencia })
  if (error) throw error
  const { error: e2 } = await sb.from('mensaje_clientas').insert(clientas.map((c) => ({ mensaje_id: id, clienta_id: c })))
  if (e2) throw e2
  const { data, error: e3 } = await sb.functions.invoke('brava-push', { body: { mensaje_id: id } })
  if (e3) return { enviados: 0, sin_avisos: clientas.length, errorPush: true }
  return data as { enviados: number; sin_avisos: number; errorPush?: boolean }
}

// ——— quién recibe ———

const enElClub = (c: ClientaClub) => !!c.club_desde

export function destinatarias(clientas: ClientaClub[], audiencia: Audiencia, elegidas: string[]): ClientaClub[] {
  const mes = new Date().getMonth() + 1
  const hace60 = Date.now() - 60 * 86400000
  switch (audiencia) {
    case 'todas':
      return clientas.filter((c) => enElClub(c) && c.acepta_promos)
    case 'cumpleaneras':
      return clientas.filter((c) => enElClub(c) && c.cumpleanos && Number(c.cumpleanos.slice(5, 7)) === mes)
    case 'inactivas':
      return clientas.filter((c) => enElClub(c) && c.acepta_promos && (!c.ultima_cita || new Date(c.ultima_cita).getTime() < hace60))
    case 'individual':
      return clientas.filter((c) => enElClub(c) && elegidas.includes(c.id))
  }
}

// ——— invitación ———

export const urlClub = (token: string) => new URL(`club/?t=${token}`, urlApp()).toString()

export function textoInvitacion(c: { nombre: string; token: string }, aj: Ajustes) {
  const nombre = c.nombre.trim().split(/\s+/)[0]
  const club = aj.nombreClub || "Club Brava e' Bella"
  return [
    `Hola ${nombre} 💅✨`,
    '',
    `Te invito al *${club}*: juntas sellos en cada cita y recibes premios y promociones solo para ti 🎁`,
    '',
    'Entra aquí, es tu acceso personal:',
    urlClub(c.token),
  ].join('\n')
}

