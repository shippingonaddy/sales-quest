import React from 'react'
import ReactDOM from 'react-dom/client'
import posthog from 'posthog-js'
import App from './App'
import './index.css'

// ─── PostHog Initialisation ───────────────────────────────────────────────────
// VITE_POSTHOG_KEY is your PostHog project API key (phc_...).
// Get it from PostHog → Project Settings → Project API key.
const posthogKey = import.meta.env.VITE_POSTHOG_KEY as string | undefined

if (posthogKey) {
  posthog.init(posthogKey, {
    api_host: 'https://us.i.posthog.com',
    capture_pageview: true,
    capture_pageleave: true,
    session_recording: {
      maskAllInputs: false,
    },
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
