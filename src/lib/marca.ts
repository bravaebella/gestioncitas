// Marca de agua: el monograma BB dorado sobre una uña (lo elige la dueña tocando la foto).
import marcaUrl from '../assets/logo/marca.webp'

export interface PosMarca {
  /** Centro de la marca, de 0 a 1 sobre el ancho y el alto de la foto. */
  x: number
  y: number
  /** Ancho de la marca respecto al lado corto de la foto. */
  tam: number
}

export const MARCA_INICIAL: PosMarca = { x: 0.5, y: 0.5, tam: 0.14 }

let marca: Promise<HTMLImageElement> | null = null
function cargarMarca() {
  marca ??= new Promise((ok, mal) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = mal
    im.src = marcaUrl
  })
  return marca
}

/** Devuelve una copia JPEG de la foto con la marca grabada (no se puede quitar después). */
export async function marcarFoto(foto: Blob, p: PosMarca): Promise<Blob> {
  const [bmp, m] = await Promise.all([createImageBitmap(foto), cargarMarca()])
  const c = document.createElement('canvas')
  c.width = bmp.width; c.height = bmp.height
  const g = c.getContext('2d')!
  g.drawImage(bmp, 0, 0)
  const w = Math.min(bmp.width, bmp.height) * p.tam
  const h = w * (m.naturalHeight / m.naturalWidth)
  const x = p.x * bmp.width - w / 2, y = p.y * bmp.height - h / 2
  // sombra suave para que se lea sobre uñas claras y oscuras
  g.save()
  g.globalAlpha = 0.5
  g.shadowColor = 'rgba(255,255,255,0.6)'
  g.shadowBlur = w * 0.08
  g.drawImage(m, x, y, w, h)
  g.restore()
  g.globalAlpha = 0.8
  g.drawImage(m, x, y, w, h)
  return new Promise((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.88))
}
