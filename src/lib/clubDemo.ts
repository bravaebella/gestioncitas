// Datos de muestra para ver el Club en desarrollo (no se usan en la app publicada).
import type { ClientaClub, MensajeEnviado, Programa } from './club'

const gen = 'p-general'
const t = (sellos: number, listos = 0) => [{ programa_id: gen, programa: 'Tarjeta de siempre', premio: 'Manicura en gel gratis', meta: 8, personal: false, sellos, premios_listos: listos, canjeados: 1 }]

export const PANEL: ClientaClub[] = [
  { id: 'c1', nombre: 'María Fernanda López', telefono: '88881111', token: 'x1', club_desde: '2026-10-02T15:00:00Z', acepta_promos: true, cumpleanos: '1995-11-28', con_avisos: true, ultima_cita: '2026-11-14T16:00:00Z', tarjetas: t(5) },
  { id: 'c2', nombre: 'Sofía Martínez', telefono: '88882222', token: 'x2', club_desde: '2026-09-12T15:00:00Z', acepta_promos: true, cumpleanos: null, con_avisos: true, ultima_cita: '2026-11-18T16:00:00Z', tarjetas: [...t(0, 1), { programa_id: 'p2', programa: 'Diciembre mágico', premio: 'Nail art navideño', meta: 4, personal: false, sellos: 2, premios_listos: 0, canjeados: 0 }] },
  { id: 'c3', nombre: 'Karla Rivas', telefono: '88883333', token: 'x3', club_desde: null, acepta_promos: false, cumpleanos: null, con_avisos: false, ultima_cita: '2026-08-01T16:00:00Z', tarjetas: t(2) },
  { id: 'c4', nombre: 'Andrea Gómez', telefono: '88884444', token: 'x4', club_desde: '2026-11-01T15:00:00Z', acepta_promos: true, cumpleanos: '1990-03-02', con_avisos: false, ultima_cita: null, tarjetas: t(1) },
]

export const PROGRAMAS: Programa[] = [
  { id: gen, nombre: 'Tarjeta de siempre', sellos_meta: 8, premio: 'Manicura en gel gratis', alcance: 'general', clienta_id: null, reemplaza_general: false, sellos_por_cita: 1, sellos_por_ambas: 2, servicio: 'todos', activo: true, desde: null, hasta: null, creado_en: '2026-11-01' },
  { id: 'p2', nombre: 'Diciembre mágico', sellos_meta: 4, premio: 'Nail art navideño', alcance: 'general', clienta_id: null, reemplaza_general: false, sellos_por_cita: 1, sellos_por_ambas: 1, servicio: 'manicura', activo: true, desde: '2026-12-01', hasta: '2026-12-31', creado_en: '2026-11-02' },
  { id: 'p3', nombre: 'VIP', sellos_meta: 5, premio: 'Pedicura spa gratis', alcance: 'personal', clienta_id: 'c2', reemplaza_general: true, sellos_por_cita: 1, sellos_por_ambas: 2, servicio: 'todos', activo: true, desde: null, hasta: null, creado_en: '2026-11-03' },
]

export const MENSAJES: MensajeEnviado[] = [
  { id: 'm1', tipo: 'promo', titulo: 'Tu mes de cumpleaños trae regalo 🎂', cuerpo: '20% de descuento…', audiencia: 'cumpleaneras', enviar_en: '2026-11-01T15:00:00Z', total: 3, leidos: 2, con_push: 2 },
]
