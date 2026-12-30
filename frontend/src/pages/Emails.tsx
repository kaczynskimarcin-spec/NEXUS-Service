import { Link } from 'react-router'
import { api, dateTime, orderNo, useAction, useData, type Email } from '../api'
import { ErrorText } from '../ui'

const LABEL = { NEW: 'Czeka na analizę', PROCESSED: 'Zlecenie utworzone', IGNORED: 'Nie jest zgłoszeniem', FAILED: 'Błąd analizy' }

export default function Emails() {
  const { data, error, reload } = useData<Email[]>('/emails')
  const action = useAction()
  return <>
    <h1>Wiadomości</h1>
    <ErrorText>{error || action.error}</ErrorText>
    {data?.length === 0 && <p className="muted">Brak wiadomości.</p>}
    {data?.map(m => (
      <details className="card" key={m.id}>
        <summary>
          <span className={`badge ${m.status}`}>{LABEL[m.status]}</span>
          <strong>{m.subject || '(bez tematu)'}</strong>
          <span className="muted">{m.sender}, {dateTime(m.receivedAt)}</span>
        </summary>
        <ErrorText>{m.error}</ErrorText>
        <p className="pre">{m.body}</p>
        {m.orderId ? <Link to={`/zlecenia/${m.orderId}`}>Zlecenie {orderNo(m.orderId)}</Link> : (
          <button disabled={action.busy} onClick={() => action.run(async () => { await api(`/emails/${m.id}/analyze`, 'POST'); reload() })}>
            {action.busy ? 'Analizuję...' : 'Analizuj ponownie'}
          </button>
        )}
      </details>
    ))}
  </>
}
