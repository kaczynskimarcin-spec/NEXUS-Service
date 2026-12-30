import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { isoDay, orderNo, STATUS, useData, type Absence, type Order, type User } from '../api'
import { ErrorText } from '../ui'

export default function Calendar({ user, office }: { user: User; office: boolean }) {
  const [week, setWeek] = useState(0)
  const monday = new Date()
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + week * 7)
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i))
  const orders = useData<Order[]>(`/orders?from=${isoDay(days[0])}&to=${isoDay(days[6])}`)
  return <>
    <header>
      <h1>Kalendarz</h1>
      <button className="plain icon" onClick={() => setWeek(week - 1)} aria-label="Poprzedni tydzień"><ChevronLeft size={18} /></button>
      <button className="plain" onClick={() => setWeek(0)}>Dziś</button>
      <button className="plain icon" onClick={() => setWeek(week + 1)} aria-label="Następny tydzień"><ChevronRight size={18} /></button>
    </header>
    <ErrorText>{orders.error}</ErrorText>
    {orders.data && (office ? <OfficeGrid days={days} orders={orders.data} />
      : <Grid days={days} orders={orders.data} technicians={[user]} absences={[]} />)}
  </>
}

function OfficeGrid({ days, orders }: { days: Date[]; orders: Order[] }) {
  const technicians = useData<User[]>('/users/technicians')
  const absences = useData<Absence[]>('/absences')
  if (!technicians.data || !absences.data) return <ErrorText>{technicians.error || absences.error}</ErrorText>
  // zlecenia osób, które nie są już aktywnymi technikami, też muszą być widoczne
  const people = new Map(technicians.data.map(t => [t.id, t]))
  orders.forEach(o => { if (o.technician && !people.has(o.technician.id)) people.set(o.technician.id, o.technician) })
  return <Grid days={days} orders={orders} technicians={[...people.values()]} absences={absences.data} />
}

function Grid({ days, orders, technicians, absences }: {
  days: Date[]; orders: Order[]; technicians: User[]; absences: Absence[]
}) {
  const visible = orders.filter(o => o.status !== 'CANCELLED').sort((a, b) => a.startsAt!.localeCompare(b.startsAt!))
  if (technicians.length === 0) return <p className="muted">Dodaj techników w zakładce Zespół.</p>
  return (
    <div className="scroll">
      <table className="calendar">
        <thead><tr><th>Technik</th>{days.map(d => (
          <th key={isoDay(d)} className={isoDay(d) === isoDay(new Date()) ? 'today' : ''}>
            {d.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric' })}
          </th>
        ))}</tr></thead>
        <tbody>{technicians.map(t => (
          <tr key={t.id}><th>{t.fullName}</th>{days.map(d => {
            const day = isoDay(d)
            return (
              <td key={day}>
                {absences.some(a => a.userId === t.id && a.startsOn <= day && a.endsOn >= day) && <span className="muted">Nieobecność</span>}
                {visible.filter(o => o.technician?.id === t.id && o.startsAt!.slice(0, 10) <= day && o.endsAt!.slice(0, 10) >= day).map(o => (
                  <Link key={o.id} to={`/zlecenia/${o.id}`} className={`visit ${o.type} ${o.status}`} title={`${orderNo(o.id)}, ${STATUS[o.status]}`}>
                    <strong>{o.startsAt!.slice(11, 16)} - {o.endsAt!.slice(11, 16)}</strong>
                    {o.client.name}
                    <small>{STATUS[o.status]}</small>
                  </Link>
                ))}
              </td>
            )
          })}</tr>
        ))}</tbody>
      </table>
    </div>
  )
}
