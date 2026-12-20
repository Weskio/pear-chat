import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { connectWorker } from './store.js'

connectWorker() // subscribe to worker events once, outside React's lifecycle

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
)
