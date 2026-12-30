import { useParams } from 'react-router'
import { api, useAction, useData, type Quote } from '../api'
import { ErrorText } from '../ui'
import { QuoteTable } from './Quotes'

/** Strona dla klienta, otwierana linkiem z wiadomości e-mail. */
export default function PublicQuote() {
  const { token } = useParams()
  const { data, error, reload } = useData<Quote & { order: string; description: string }>(`/public/quotes/${token}`)
  const action = useAction()
  if (!data) return <main className="public"><ErrorText>{error && 'Nie znaleziono wyceny.'}</ErrorText></main>
  const decide = (d: string) => action.run(async () => { await api(`/public/quotes/${token}/${d}`, 'POST'); reload() })
  return (
    <main className="public">
      <section className="card">
        <h1>Wycena do zlecenia {data.order}</h1>
        <p className="pre">{data.description}</p>
        <QuoteTable quote={data} />
        <ErrorText>{action.error}</ErrorText>
        {data.status === 'SENT' ? (
          <div className="actions">
            <button disabled={action.busy} onClick={() => decide('accept')}>Akceptuję wycenę</button>
            <button className="plain" disabled={action.busy} onClick={() => decide('reject')}>Odrzucam</button>
          </div>
        ) : <p><strong>{data.status === 'ACCEPTED' ? 'Wycena zaakceptowana. Dziękujemy.' : 'Wycena odrzucona.'}</strong></p>}
      </section>
    </main>
  )
}
