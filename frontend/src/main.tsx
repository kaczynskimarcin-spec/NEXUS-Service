import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/figtree'
import App from './App'
import './style.css'

createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>)
