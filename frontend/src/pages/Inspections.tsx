import { Link } from 'react-router'
import { date, deviceName, isoDay, useData, type Device } from '../api'
import { ErrorText, Table } from '../ui'

export default function Inspections() {
  const { data, error } = useData<Device[]>('/inspections')
  const today = isoDay(new Date())
  return <>
    <h1>Przeglądy</h1>
    <p className="muted">Zaległe i przypadające w ciągu 60 dni. Klient dostaje przypomnienie 14 dni przed terminem.</p>
    <ErrorText>{error}</ErrorText>
    {data && <Table head={['Termin', 'Klient', 'Urządzenie', 'Przypomnienie', '']} empty="Brak nadchodzących przeglądów.">
      {data.map(d => (
        <tr key={d.id}>
          <td>{date(d.nextInspectionOn)} {d.nextInspectionOn! < today && <span className="badge urgent">Zaległy</span>}</td>
          <td><Link to={`/klienci/${d.client.id}`}>{d.client.name}</Link></td>
          <td>{[deviceName(d), d.location].filter(Boolean).join(', ')}</td>
          <td>{d.reminderSentFor === d.nextInspectionOn ? 'Przekazane do wysyłki' : d.client.email ? 'Zaplanowane' : 'Brak adresu e-mail'}</td>
          <td><Link to={`/zlecenia?nowe&klient=${d.client.id}&urzadzenie=${d.id}`}>Utwórz zlecenie</Link></td>
        </tr>
      ))}
    </Table>}
  </>
}
