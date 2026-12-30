import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { api, ApiError, ROLE, useAction, type User } from './api'
import { ErrorText, Field } from './ui'
import Calendar from './pages/Calendar'
import ClientPage from './pages/ClientPage'
import Clients from './pages/Clients'
import Dashboard from './pages/Dashboard'
import Emails from './pages/Emails'
import Inspections from './pages/Inspections'
import OrderPage from './pages/OrderPage'
import Orders from './pages/Orders'
import PublicQuote from './pages/PublicQuote'
import Staff from './pages/Staff'

export default function App() {
  return (
    <Routes>
      <Route path="/wycena/:token" element={<PublicQuote />} />
      <Route path="*" element={<Panel />} />
    </Routes>
  )
}

function Panel() {
  const [user, setUser] = useState<User | null>()
  const [error, setError] = useState('')
  const load = () => api<User>('/auth/me').then(setUser, (e: ApiError) => {
    setUser(null)
    setError(e.status === 401 ? '' : e.message)
  })
  useEffect(() => { load() }, [])

  if (user === undefined) return null
  if (user === null) return <Login onLogin={load} error={error} />
  const office = user.role !== 'TECHNICIAN'
  return (
    <div className="layout">
      <nav>
        <strong className="brand">NEXUS Service</strong>
        {office && <NavLink to="/" end>Pulpit</NavLink>}
        <NavLink to="/zlecenia">Zlecenia</NavLink>
        <NavLink to="/kalendarz">Kalendarz</NavLink>
        {office && <>
          <NavLink to="/klienci">Klienci</NavLink>
          <NavLink to="/przeglady">Przeglądy</NavLink>
          <NavLink to="/wiadomosci">Wiadomości</NavLink>
          <NavLink to="/pracownicy">Pracownicy</NavLink>
        </>}
        <div className="account">
          <span>{user.fullName}<small>{ROLE[user.role]}</small></span>
          <button className="plain" onClick={() => api('/auth/logout', 'POST').finally(() => location.assign('/'))}>Wyloguj</button>
        </div>
      </nav>
      <Page user={user} office={office} />
    </div>
  )
}

function Page({ user, office }: { user: User; office: boolean }) {
  const { pathname } = useLocation()
  return (
    <main key={pathname}>
      <Routes>
        <Route path="/zlecenia" element={<Orders office={office} />} />
        <Route path="/zlecenia/:id" element={<OrderPage office={office} />} />
        <Route path="/kalendarz" element={<Calendar user={user} office={office} />} />
        {office && <>
          <Route path="/" element={<Dashboard />} />
          <Route path="/klienci" element={<Clients />} />
          <Route path="/klienci/:id" element={<ClientPage />} />
          <Route path="/przeglady" element={<Inspections />} />
          <Route path="/wiadomosci" element={<Emails />} />
          <Route path="/pracownicy" element={<Staff admin={user.role === 'ADMIN'} />} />
        </>}
        <Route path="*" element={<Navigate to={office ? '/' : '/zlecenia'} replace />} />
      </Routes>
    </main>
  )
}

function Login({ onLogin, error }: { onLogin: () => Promise<void>; error: string }) {
  const action = useAction()
  return (
    <form className="card login" onSubmit={e => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      action.run(async () => {
        await api('/auth/login', 'POST', new URLSearchParams({
          username: String(f.get('username')), password: String(f.get('password')),
        })).catch((err: ApiError) => {
          throw err.status === 401 ? new Error('Niepoprawny e-mail lub hasło') : err
        })
        await onLogin()
      })
    }}>
      <h1>NEXUS Service</h1>
      <Field label="E-mail" name="username" type="email" autoComplete="username" required autoFocus />
      <Field label="Hasło" name="password" type="password" autoComplete="current-password" required />
      <ErrorText>{action.error || error}</ErrorText>
      <button disabled={action.busy}>Zaloguj</button>
    </form>
  )
}
