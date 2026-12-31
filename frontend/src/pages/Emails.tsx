import { Link } from 'react-router'
import { Trash2 } from 'lucide-react'
import { api, dateTime, orderNo, useAction, useData, type Email } from '../api'
import { ErrorText } from '../ui'

const LABEL = { NEW: 'Czeka na analizę', PROCESSED: 'Zlecenie utworzone', IGNORED: 'Nie jest zgłoszeniem', FAILED: 'Błąd analizy' }

export default function Emails({ onChange }: { onChange: () => void }) {
  const { data, error, reload } = useData<Email[]>('/emails')
  const action = useAction()
  const remove = (m: Email) => {
    if (!confirm(m.orderId ? `Usunąć wiadomość? Zlecenie ${orderNo(m.orderId)} zostanie.` : 'Usunąć wiadomość?')) return
    action.run(async () => { await api(`/emails/${m.id}`, 'DELETE'); reload(); onChange() })
  }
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
          <button className="plain icon danger" aria-label={`Usuń wiadomość: ${m.subject}`} title="Usuń" disabled={action.busy}
            onClick={e => { e.preventDefault(); remove(m) }}><Trash2 size={18} /></button>
        </summary>
        <ErrorText>{m.error}</ErrorText>
        <p className="pre">{m.body}</p>
        {m.orderId ? <Link to={`/zlecenia/${m.orderId}`}>Zlecenie {orderNo(m.orderId)}</Link> : (
          <button disabled={action.busy} onClick={() => action.run(async () => { await api(`/emails/${m.id}/analyze`, 'POST'); reload(); onChange() })}>
            {action.busy ? 'Analizuję...' : 'Analizuj ponownie'}
          </button>
        )}
      </details>
    ))}
  </>
}
