import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { refreshUser } from './lib/auth'

// Restore the session (and its saved preferences) if a token is stored.
refreshUser()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
