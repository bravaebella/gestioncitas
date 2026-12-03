// Datos de muestra para ver la página en desarrollo (?demo). No se usan en la versión publicada.
function muestra(h1: number, h2: number) {
  const c = document.createElement('canvas'); c.width = 400; c.height = 500
  const g = c.getContext('2d')!
  const gr = g.createLinearGradient(0, 0, 400, 500)
  gr.addColorStop(0, `hsl(${h1} 55% 72%)`); gr.addColorStop(1, `hsl(${h2} 45% 38%)`)
  g.fillStyle = gr; g.fillRect(0, 0, 400, 500)
  for (let i = 0; i < 5; i++) { g.fillStyle = `hsla(${h1} 70% 90% / .6)`; g.beginPath(); g.ellipse(80 + i * 60, 260 + (i % 2) * 30, 22, 46, 0, 0, 7); g.fill() }
  return c.toDataURL('image/jpeg', 0.85)
}
export function datosDemo() {
  const t = ['manicura', 'pedicura'] as const
  return {
    estudio: { nombre: "Brava e' Bella Nail's Studio", whatsapp: '82062153', codigo_pais: '505' },
    obras: Array.from({ length: 7 }, (_, i) => ({
      id: 'd' + i, titulo: ['Nude almendra', 'Francés dorado', '', 'Rosa perla', 'Glitter', '', 'Baby boomer'][i], tipo: t[i % 3 === 1 ? 1 : 0],
      medio: 'foto' as const, url: muestra(340 - i * 12, 20 + i * 15), fecha: new Date(Date.now() - i * 86400000 * 3).toISOString(),
    })),
  }
}
