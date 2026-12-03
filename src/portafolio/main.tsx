import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PortafolioPublico } from './PortafolioPublico'
import './portafolio.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PortafolioPublico />
  </StrictMode>,
)
