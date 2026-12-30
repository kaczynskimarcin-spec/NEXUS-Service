import { useEffect } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { isoDay, orderNo, STATUS, TYPE, useData, type Absence, type Order, type User } from '../api'
import { Avatar, ErrorText } from '../ui'

/** Godzina w danym dniu jako ułamek; wizyty wielodniowe są przycinane do tego dnia. */
const hourOn = (day: string, at: string) =>
  at.slice(0, 10) < day ? 0 : at.slice(0, 10) > day ? 24 : Number(at.slice(11, 13)) + Number(at.slice(14, 16)) / 60

export default function DaySchedule({ day, setDay, highlight, version }: {
  day: Date; setDay: (d: Date) => void; highlight?: number; version: number
}) {
  const iso = isoDay(day)
  const technicians = useData<User[]>('/users/technicians')
  const absences = useData<Absence[]>('/absences')
  const orders = useData<Order[]>(`/orders?from=${iso}&to=${iso}`)
  useEffect(orders.reload, [version, orders.reload])
  const error = technicians.error || absences.error || orders.error
  if (!technicians.data || !absences.data || !orders.data) return <ErrorText>{error}</ErrorText>

  const visits = orders.data.filter(o => o.technician && o.status !== 'CANCELLED'
    && o.startsAt!.slice(0, 10) <= iso && o.endsAt!.slice(0, 10) >= iso)
  const people = new Map(technicians.data.map(t => [t.id, t]))
  visits.forEach(o => { if (!people.has(o.technician!.id)) people.set(o.technician!.id, o.technician!) })

  const first = Math.floor(Math.min(8, ...technicians.data.map(t => parseInt(t.workStart)), ...visits.map(o => hourOn(iso, o.startsAt!))))
  const last = Math.ceil(Math.max(16, ...technicians.data.map(t => hourOn(iso, `${iso}T${t.workEnd}`)), ...visits.map(o => hourOn(iso, o.endsAt!))))
  const left = (h: number) => `${((h - first) / (last - first)) * 100}%`
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  const now = new Date()
  const nowHour = now.getHours() + now.getMinutes() / 60
  const showNow = isoDay(now) === iso && nowHour >= first && nowHour <= last
  const move = (n: number) => setDay(new Date(day.getFullYear(), day.getMonth(), day.getDate() + n))

  return (
    <section className="card">
      <header>
        <h2>Harmonogram zespołu</h2>
        <span className="muted">{day.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'long' })}</span>
        <button className="plain" onClick={() => setDay(new Date())}>Dzisiaj</button>
        <button className="plain icon" onClick={() => move(-1)} aria-label="Poprzedni dzień"><ChevronLeft size={18} /></button>
        <button className="plain icon" onClick={() => move(1)} aria-label="Następny dzień"><ChevronRight size={18} /></button>
      </header>
      <ErrorText>{error}</ErrorText>
      {people.size === 0 ? <p className="muted">Dodaj techników w zakładce <Link to="/pracownicy">Zespół</Link>, a zobaczysz tu ich dzień.</p> : (
        <div className="timeline-scroll">
          <div className="timeline">
            <div className="hours">{ticks.map(h => <span key={h} style={{ left: left(h) }}>{h}:00</span>)}</div>
            {[...people.values()].map(t => (
              <div className="row" key={t.id}>
                <div className="who"><Avatar name={t.fullName} /><strong>{t.fullName}</strong></div>
                <div className="track">
                  {ticks.map(h => <i key={h} style={{ left: left(h) }} />)}
                  {absences.data!.some(a => a.userId === t.id && a.startsOn <= iso && a.endsOn >= iso) && <span className="away">Nieobecność</span>}
                  {visits.filter(o => o.technician!.id === t.id).map(o => {
                    const from = hourOn(iso, o.startsAt!), to = hourOn(iso, o.endsAt!)
                    const label = `${o.startsAt!.slice(11, 16)} - ${o.endsAt!.slice(11, 16)}, ${o.client.name}, ${STATUS[o.status]}`
                    return (
                      <Link key={o.id} to={`/zlecenia/${o.id}`} title={`${orderNo(o.id)}, ${label}`}
                        className={`visit ${o.type} ${o.status} ${o.id === highlight ? 'highlight' : ''}`}
                        style={{ left: left(from), width: `${((to - from) / (last - first)) * 100}%` }}>
                        <strong>{TYPE[o.type]}</strong><small>{o.client.name}</small>
                      </Link>
                    )
                  })}
                  {showNow && <b className="now" style={{ left: left(nowHour) }} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
