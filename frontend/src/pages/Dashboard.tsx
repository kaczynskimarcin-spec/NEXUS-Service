import { Link } from 'react-router'
import { useData } from '../api'
import { ErrorText, Table } from '../ui'

interface Data {
  totals: {
    toConfirm: number; active: number; doneLast30Days: number; avgHoursToComplete: number | null
    emailsToHandle: number; quotesWaiting: number; inspectionsDue: number; unsentNotifications: number
  }
  technicians: { name: string; done: number; avgVisitHours: number | null; planned: number }[]
}

const hours = (h: number | null) => h === null ? '-'
  : h >= 48 ? `${(h / 24).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} dni`
  : `${h.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} godz.`

export default function Dashboard() {
  const { data, error } = useData<Data>('/dashboard')
  if (!data) return <ErrorText>{error}</ErrorText>
  const t = data.totals
  const tiles: [string, number | string, string?][] = [
    ['Zlecenia do zatwierdzenia', t.toConfirm, '/zlecenia'],
    ['Zatwierdzone i w trakcie', t.active, '/kalendarz'],
    ['Wiadomości do obsłużenia', t.emailsToHandle, '/wiadomosci'],
    ['Przeglądy w ciągu 30 dni', t.inspectionsDue, '/przeglady'],
    ['Wyceny czekające na klienta', t.quotesWaiting],
    ['Zakończone, ostatnie 30 dni', t.doneLast30Days],
    ['Średnio od zgłoszenia do końca', hours(t.avgHoursToComplete)],
  ]
  return <>
    <h1>Pulpit</h1>
    {t.unsentNotifications > 0 && (
      <p className="error">Niewysłane powiadomienia: {t.unsentNotifications}. Sprawdź workflow wysyłki w n8n.</p>
    )}
    <div className="tiles">
      {tiles.map(([label, value, to]) => {
        const content = <><span>{label}</span><strong>{value}</strong></>
        return to ? <Link className="card tile" key={label} to={to}>{content}</Link>
          : <div className="card tile" key={label}>{content}</div>
      })}
    </div>
    <h2>Technicy, ostatnie 30 dni</h2>
    <Table head={['Technik', 'Zakończone', 'Średni czas wizyty', 'Zaplanowane']} empty="Brak aktywnych techników.">
      {data.technicians.map((r, i) => (
        <tr key={i}><td>{r.name}</td><td>{r.done}</td><td>{hours(r.avgVisitHours)}</td><td>{r.planned}</td></tr>
      ))}
    </Table>
  </>
}
