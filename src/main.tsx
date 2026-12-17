import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { retryPendingAnswers } from './lib/submitAnswers'
import { LazyResults } from './results/LazyResults'

// /results is Arnav's private mailbox (never linked from her flow); every other
// path is the game, which reads ?play and ?q=N itself
const path = window.location.pathname.replace(/\/+$/, '') || '/'
const isResults = path === '/results'

// answers that couldn't be delivered last time get another go
if (!isResults) void retryPendingAnswers()

createRoot(document.getElementById('root')!).render(<StrictMode>{isResults ? <LazyResults /> : <App />}</StrictMode>)
