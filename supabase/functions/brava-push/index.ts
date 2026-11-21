// Envía las notificaciones push de un mensaje del Club a las clientas que lo reciben.
// La llaman: la app de la dueña (con su sesión) y la base de datos para los avisos
// automáticos (con el encabezado x-brava-secreto). Por eso se publica sin JWT obligatorio.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const admin = createClient(URL_SB, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  db: { schema: 'brava' },
  auth: { persistSession: false },
})
const URL_CLUB = 'https://bravaebella.github.io/gestioncitas/club/'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

let config: Record<string, string> | null = null
async function leerConfig() {
  if (config) return config
  const { data, error } = await admin.from('config_interna').select('clave, valor')
  if (error) throw error
  config = Object.fromEntries((data ?? []).map((r) => [r.clave, r.valor]))
  webpush.setVapidDetails('mailto:f.chirips@icloud.com', config.vapid_publica, config.vapid_privada)
  return config
}

async function autorizado(req: Request, cfg: Record<string, string>) {
  const secreto = req.headers.get('x-brava-secreto')
  if (secreto && secreto === cfg.push_secreto) return true
  const auth = req.headers.get('Authorization')
  if (!auth) return false
  const usuario = createClient(URL_SB, Deno.env.get('SUPABASE_ANON_KEY')!, {
    db: { schema: 'brava' },
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  })
  const { data } = await usuario.rpc('es_miembro')
  return data === true
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const cfg = await leerConfig()
    if (!(await autorizado(req, cfg))) return json({ error: 'sin_permiso' }, 401)

    const { mensaje_id } = await req.json()
    const { data: m, error: em } = await admin.from('mensajes').select('id, tipo, titulo, cuerpo').eq('id', mensaje_id).maybeSingle()
    if (em) throw em
    if (!m) return json({ error: 'mensaje_no_existe' }, 404)

    const { data: destinos, error: ed } = await admin
      .from('mensaje_clientas')
      .select('clienta_id, clientas(club_token)')
      .eq('mensaje_id', mensaje_id)
      .is('push_en', null)
    if (ed) throw ed

    let enviados = 0
    let sinAvisos = 0
    for (const d of destinos ?? []) {
      const token = (d.clientas as unknown as { club_token: string } | null)?.club_token
      const { data: subs } = await admin.from('push_suscripciones').select('id, endpoint, p256dh, auth').eq('clienta_id', d.clienta_id)
      if (!subs?.length) { sinAvisos++; continue }
      const carga = JSON.stringify({
        title: m.titulo,
        body: m.cuerpo,
        url: `${URL_CLUB}?t=${token}${m.tipo === 'premio' ? '&ver=premio' : '&ver=buzon'}`,
        tag: m.id,
      })
      let alguno = false
      for (const s of subs) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 60 * 60 * 24 * 3, urgency: 'high' })
          alguno = true
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode
          // El teléfono ya no acepta avisos (app borrada o permiso quitado): se olvida esa suscripción.
          if (code === 404 || code === 410) await admin.from('push_suscripciones').delete().eq('id', s.id)
          else console.error('push', code, (e as Error).message)
        }
      }
      if (alguno) {
        enviados++
        await admin.from('mensaje_clientas').update({ push_en: new Date().toISOString() }).eq('mensaje_id', mensaje_id).eq('clienta_id', d.clienta_id)
      } else sinAvisos++
    }
    await admin.from('mensajes').update({ enviado_en: new Date().toISOString() }).eq('id', mensaje_id)
    return json({ enviados, sin_avisos: sinAvisos })
  } catch (e) {
    console.error(e)
    return json({ error: (e as Error).message }, 500)
  }
})
