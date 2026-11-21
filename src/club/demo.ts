// Datos de muestra para ver el Club en desarrollo (?t=demo). No se usan en la app publicada.
import type { DatosClub } from './datos'

export function datosDemo(registrada = false): DatosClub {
  const premio = new URLSearchParams(location.search).get('premio') === '1'
  const nueva = new URLSearchParams(location.search).get('nueva') === '1' && !registrada
  const en = (d: number, h: number) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, 30, 0, 0); return x.toISOString() }
  return {
    clienta: { nombre: 'María Fernanda López', cumpleanos: null, acepta_promos: true, club_desde: nueva ? null : '2026-10-02T15:00:00Z' },
    estudio: { nombre: "Brava e' Bella Nail's Studio", club: "Club Brava e' Bella", telefono_pais: '505', whatsapp: '88887777' },
    tarjetas: [
      { programa: 'Tarjeta de siempre', premio: 'Manicura en gel gratis', meta: 8, personal: false, hasta: null, sellos: premio ? 0 : 5, premios_listos: premio ? 1 : 0, completadas: premio ? 1 : 0 },
      { programa: 'Diciembre mágico', premio: 'Nail art navideño gratis', meta: 4, personal: false, hasta: '2026-12-31', sellos: 2, premios_listos: 0, completadas: 0 },
    ],
    proximas: [{ inicio: en(3, 14), fin: en(3, 16), tipo: 'ambas', tratamientos: ['Esmaltado en gel', 'Pedicura spa'] }],
    historial: [{ inicio: en(-12, 10), tipo: 'manicura' }, { inicio: en(-40, 15), tipo: 'ambas' }],
    mensajes: [
      { id: 'm1', tipo: 'promo', titulo: 'Viernes de gel 💅', cuerpo: '15% de descuento en esmaltado en gel este viernes. Muestra este mensaje al llegar.', fecha: en(0, 9), leido: false },
      { id: 'm2', tipo: 'sello', titulo: '💅 ¡Sumaste un sello!', cuerpo: 'Llevas 5 de 8. Te faltan 3 para: Manicura en gel gratis 🎁', fecha: en(-12, 11), leido: true },
    ],
  }
}
