import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AppearanceProvider } from './context/AppearanceContext'
import { ThemeProvider } from './context/ThemeContext'
import './index.css'
import App from './App.tsx'
import { EgoWindow } from './components/Ego'
import { AnimationProvider } from './context/AnimationContext'

const guardianWindow = location.search === '?ego-overlay' || location.search === '?ego-complete'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {guardianWindow ? <AnimationProvider><EgoWindow /></AnimationProvider> : <BrowserRouter>
      <ThemeProvider>
        <AppearanceProvider>
          <App />
        </AppearanceProvider>
      </ThemeProvider>
    </BrowserRouter>}
  </StrictMode>,
)
