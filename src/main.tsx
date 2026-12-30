import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { applyTheme, DEFAULT_THEME, getTheme } from './lib/theme'
import './index.css'

applyTheme(getTheme(DEFAULT_THEME))

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
