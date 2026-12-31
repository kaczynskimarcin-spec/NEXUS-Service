import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { CalendarDays, ClipboardList, HardHat, LayoutGrid, LogOut, Mail, Users, Wrench, type LucideIcon } from 'lucide-react'
import { api, ApiError, ROLE, useAction, useData, type Dashboard as Summary, type User } from './api'
import { Avatar, ErrorText, Field } from './ui'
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

  const office = !!user && user.role !== 'TECHNICIAN'
  const { pathname } = useLocation()
  const { data: summary, reload } = useData<Summary>(office ? '/dashboard' : null)
  useEffect(reload, [pathname, reload])

  if (user === undefined) return null
  if (user === null) return <Login onLogin={load} error={error} />
  const item = (to: string, Icon: LucideIcon, label: string, count = 0) => (
    <NavLink to={to} end={to === '/'}><Icon size={20} />{label}{count > 0 && <span className="count">{count}</span>}</NavLink>
  )
  return (
    <div className="layout">
      <nav>
        <Brand />
        {office && item('/', LayoutGrid, 'Pulpit')}
        {item('/zlecenia', ClipboardList, 'Zlecenia', summary?.totals.toConfirm)}
        {item('/kalendarz', CalendarDays, 'Kalendarz')}
        {office && <>
          {item('/klienci', Users, 'Klienci')}
          {item('/przeglady', Wrench, 'Przeglądy')}
          {item('/wiadomosci', Mail, 'Wiadomości', summary?.totals.emailsToHandle)}
          {item('/pracownicy', HardHat, 'Zespół')}
        </>}
        <div className="account">
          <Avatar name={user.fullName} />
          <span>{user.fullName}<small>{ROLE[user.role]}</small></span>
          <button className="plain icon" aria-label="Wyloguj" title="Wyloguj"
            onClick={() => api('/auth/logout', 'POST').finally(() => location.assign('/'))}><LogOut size={18} /></button>
        </div>
      </nav>
      <Page user={user} office={office} summary={summary} reloadSummary={reload} />
    </div>
  )
}

const Brand = () => (
  <div className="brand"><img src="/logo.svg" alt="" width={42} /><span><strong>NEXUS</strong>Service</span></div>
)

function Page({ user, office, summary, reloadSummary }: {
  user: User; office: boolean; summary?: Summary; reloadSummary: () => void
}) {
  const { pathname } = useLocation()
  return (
    <main key={pathname}>
      <Routes>
        <Route path="/zlecenia" element={<Orders office={office} />} />
        <Route path="/zlecenia/:id" element={<OrderPage office={office} />} />
        <Route path="/kalendarz" element={<Calendar user={user} office={office} />} />
        {office && <>
          <Route path="/" element={<Dashboard summary={summary} reloadSummary={reloadSummary} />} />
          <Route path="/klienci" element={<Clients />} />
          <Route path="/klienci/:id" element={<ClientPage />} />
          <Route path="/przeglady" element={<Inspections />} />
          <Route path="/wiadomosci" element={<Emails onChange={reloadSummary} />} />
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
          throw err.status === 401 ? new Error('Niepoprawny e-mail lub hasło')
            : err.status === 429 ? new Error('Zbyt wiele prób logowania, odczekaj minutę') : err
        })
        await onLogin()
      })
    }}>
      <Brand />
      <Field label="E-mail" name="username" type="email" autoComplete="username" required autoFocus />
      <Field label="Hasło" name="password" type="password" autoComplete="current-password" required />
      <ErrorText>{action.error || error}</ErrorText>
      <button disabled={action.busy}>Zaloguj</button>
    </form>
  )
}
