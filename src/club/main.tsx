import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ClubApp } from './ClubApp'
import './club.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ClubApp />
  </StrictMode>,
)
