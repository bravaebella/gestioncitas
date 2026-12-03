// Portafolio público: lista de trabajos visibles con enlaces temporales a las fotos y videos.
// Solo lectura y solo lo marcado como visible; se publica sin JWT porque lo abren los clientes.
// Las fotos se guardan ya con la marca de agua (una sola versión).

import { createClient } from 'npm:@supabase/supabase-js@2'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  db: { schema: 'brava' },
  auth: { persistSession: false },
})

const cabeceras = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=300',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cabeceras })
  try {
    const [{ data: aj }, { data: obras, error }] = await Promise.all([
      admin.from('ajustes').select('nombre_estudio, whatsapp_estudio, codigo_pais').maybeSingle(),
      admin.from('portafolio').select('id, titulo, tipo, medio, ruta, marcada, creado_en').eq('visible', true).order('creado_en', { ascending: false }).limit(200),
    ])
    if (error) throw error
    const lista = (obras ?? []).map((o) => ({ ...o, archivo: o.ruta }))
    const rutas = lista.map((o) => o.archivo)
    const firmadas = rutas.length
      ? (await admin.storage.from('brava-portafolio').createSignedUrls(rutas, 60 * 60 * 6)).data ?? []
      : []
    const url = new Map(firmadas.map((f) => [f.path, f.signedUrl]))
    return new Response(JSON.stringify({
      estudio: { nombre: aj?.nombre_estudio ?? "Brava e' Bella", whatsapp: aj?.whatsapp_estudio ?? '', codigo_pais: aj?.codigo_pais ?? '505' },
      obras: lista.filter((o) => url.get(o.archivo)).map((o) => ({
        id: o.id, titulo: o.titulo, tipo: o.tipo, medio: o.medio, url: url.get(o.archivo), marcada: !!o.marcada, fecha: o.creado_en,
      })),
    }), { headers: cabeceras })
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'no_disponible' }), { status: 500, headers: cabeceras })
  }
})
