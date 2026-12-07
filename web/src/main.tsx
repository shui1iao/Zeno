import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import './styles/system.css'
import './styles.css'
import './styles/admin-shell.css'
import './styles/touch.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
