import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, formValues, useAction, useData, type Client } from '../api'
import { ErrorText, Field, Table } from '../ui'

export default function Clients() {
  const { data, error } = useData<Client[]>('/clients')
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()
  const q = search.toLowerCase()
  const found = data?.filter(c => [c.name, c.email, c.phone, c.address].some(v => v?.toLowerCase().includes(q)))
  return <>
    <header>
      <h1>Klienci</h1>
      <Field label="Szukaj" type="search" value={search} onChange={e => setSearch(e.target.value)} />
      {!adding && <button onClick={() => setAdding(true)}>Nowy klient</button>}
    </header>
    {adding && <ClientForm onCancel={() => setAdding(false)}
      onSave={async body => navigate(`/klienci/${(await api<Client>('/clients', 'POST', body)).id}`)} />}
    <ErrorText>{error}</ErrorText>
    {found && <Table head={['Nazwa', 'E-mail', 'Telefon', 'Adres']} empty="Brak klientów.">
      {found.map(c => (
        <tr key={c.id}><td><Link to={`/klienci/${c.id}`}>{c.name}</Link></td><td>{c.email ?? '-'}</td><td>{c.phone ?? '-'}</td><td>{c.address ?? '-'}</td></tr>
      ))}
    </Table>}
  </>
}

export function ClientForm({ client, onSave, onCancel }: {
  client?: Client; onSave: (body: unknown) => Promise<unknown>; onCancel: () => void
}) {
  const action = useAction()
  return (
    <form className="card grid" onSubmit={e => { e.preventDefault(); const v = formValues(e.currentTarget); action.run(() => onSave(v)) }}>
      <Field label="Nazwa" name="name" defaultValue={client?.name} required autoFocus />
      <Field label="E-mail" name="email" type="email" defaultValue={client?.email ?? ''} />
      <Field label="Telefon" name="phone" type="tel" defaultValue={client?.phone ?? ''} />
      <Field label="Adres" name="address" defaultValue={client?.address ?? ''} />
      <label className="wide">Notatki<textarea name="notes" rows={2} defaultValue={client?.notes ?? ''} /></label>
      <ErrorText>{action.error}</ErrorText>
      <div className="actions">
        <button disabled={action.busy}>Zapisz</button>
        <button type="button" className="plain" onClick={onCancel}>Anuluj</button>
      </div>
    </form>
  )
}
