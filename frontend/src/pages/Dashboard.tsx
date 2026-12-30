import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Building2, Clock, MapPin, Plus, Sparkles } from 'lucide-react'
import { api, dateTime, deviceName, orderNo, TYPE, useAction, useData, type Dashboard as Summary, type Order } from '../api'
import { Avatar, ErrorText, Table } from '../ui'
import DaySchedule from './DaySchedule'

const VisitMap = lazy(() => import('./VisitMap'))

const hours = (h: number | null) => h === null ? '-'
  : h >= 48 ? `${(h / 24).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} dni`
  : `${h.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} godz.`

export default function Dashboard({ summary, reloadSummary }: { summary?: Summary; reloadSummary: () => void }) {
  const fresh = useData<Order[]>('/orders?status=NEW')
  const proposed = useData<Order[]>('/orders?status=PROPOSED')
  const [selectedId, setSelectedId] = useState<number>()
  const [day, setDay] = useState(() => new Date())
  const [version, setVersion] = useState(0)

  const refresh = () => { fresh.reload(); proposed.reload(); reloadSummary(); setVersion(v => v + 1) }
  // nowe zgłoszenia z e-maili pojawiają się bez odświeżania strony
  useEffect(() => {
    const timer = setInterval(refresh, 60_000)
    return () => clearInterval(timer)
  }, [])

  const queue = fresh.data && proposed.data && [...fresh.data, ...proposed.data]
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.id - b.id)
  const selected = queue?.find(o => o.id === selectedId) ?? queue?.[0]
  const t = summary?.totals

  return <>
    <header>
      <h1>Plan dnia</h1>
      <span className="today-label">{new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      <Link className="button" to="/zlecenia?nowe"><Plus size={18} />Nowe zlecenie</Link>
    </header>
    <ErrorText>{fresh.error || proposed.error}</ErrorText>
    {!!t?.unsentNotifications && (
      <p className="error">Niewysłane powiadomienia: {t.unsentNotifications}. Sprawdź workflow wysyłki w n8n.</p>
    )}

    {queue && <section className="card dispatch">
      <div className="queue">
        <h2>Do zatwierdzenia</h2>
        {queue.length === 0 && <p className="muted">Wszystko zatwierdzone. Nowe zgłoszenia pojawią się tutaj.</p>}
        <ul>{queue.map(o => (
          <li key={o.id}>
            <button aria-pressed={o.id === selected?.id} onClick={() => {
              setSelectedId(o.id)
              if (o.startsAt) setDay(new Date(o.startsAt))
            }}>
              <span className="what"><strong>{o.description}</strong><small>{o.client.name}</small></span>
              {o.urgent && <span className="badge urgent">Pilne</span>}
              <span className="when">{o.startsAt ? dateTime(o.startsAt) : 'Brak terminu'}</span>
            </button>
          </li>
        ))}</ul>
      </div>
      {selected && <Suggestion key={selected.id} order={selected} onDone={refresh} />}
    </section>}

    <DaySchedule day={day} setDay={setDay} highlight={selected?.id} version={version} />

    {summary && t && <section className="card">
      <h2>Statystyki</h2>
      <dl className="stats">
        <div><dt>Zakończone w 30 dni</dt><dd>{t.doneLast30Days}</dd></div>
        <div><dt>Od zgłoszenia do końca</dt><dd>{hours(t.avgHoursToComplete)}</dd></div>
        <div><dt>Zatwierdzone i w trakcie</dt><dd>{t.active}</dd></div>
        <div><dt>Wyceny u klientów</dt><dd>{t.quotesWaiting}</dd></div>
        <div><dt>Przeglądy w ciągu 30 dni</dt><dd><Link to="/przeglady">{t.inspectionsDue}</Link></dd></div>
      </dl>
      <Table head={['Technik', 'Zakończone w 30 dni', 'Średni czas wizyty', 'Zaplanowane']} empty="Brak aktywnych techników.">
        {summary.technicians.map((r, i) => (
          <tr key={i}><td>{r.name}</td><td>{r.done}</td><td>{hours(r.avgVisitHours)}</td><td>{r.planned}</td></tr>
        ))}
      </Table>
    </section>}

    <Suspense><VisitMap day={day} version={version} /></Suspense>
  </>
}

function Suggestion({ order: o, onDone }: { order: Order; onDone: () => void }) {
  const action = useAction()
  return (
    <div className="suggestion">
      <div className="top"><span>{orderNo(o.id)}, {TYPE[o.type].toLowerCase()}</span>{o.urgent && <span className="badge urgent">Pilne</span>}</div>
      <h2>{o.description}</h2>
      <p className="line"><Building2 size={20} />{[o.client.name, o.device && deviceName(o.device)].filter(Boolean).join(', ')}</p>
      <p className="line"><MapPin size={20} />{o.client.address ?? 'Brak adresu'}</p>
      <hr />
      {o.technician ? <>
        <p className="line suggested"><Sparkles size={20} />Sugerowany technik</p>
        <p className="line person"><Avatar name={o.technician.fullName} /><strong>{o.technician.fullName}</strong></p>
        <p className="line"><Clock size={20} />{dateTime(o.startsAt)} - {o.endsAt!.slice(11, 16)}</p>
      </> : <p className="muted">Nie ma wolnego technika z tą kompetencją. Otwórz zlecenie i ustal termin ręcznie.</p>}
      <ErrorText>{action.error}</ErrorText>
      <div className="actions">
        {o.technician && <button disabled={action.busy}
          onClick={() => action.run(async () => { await api(`/orders/${o.id}/confirm`, 'POST'); onDone() })}>
          Zatwierdź i powiadom<ArrowRight size={18} />
        </button>}
        <Link className="button plain" to={`/zlecenia/${o.id}`}>{o.technician ? 'Zmień' : 'Otwórz zlecenie'}</Link>
      </div>
    </div>
  )
}
