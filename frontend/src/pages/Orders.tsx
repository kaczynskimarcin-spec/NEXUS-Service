import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { api, dateTime, orderNo, STATUS, TYPE, useAction, useData, type Client, type Order } from '../api'
import { ErrorText, Select, Status, Table } from '../ui'
import OrderFields, { orderBody } from './OrderFields'

export default function Orders({ office }: { office: boolean }) {
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(params.has('nowe'))
  const status = params.get('status') ?? ''
  const { data, error } = useData<Order[]>(`/orders${status ? `?status=${status}` : ''}`)
  return <>
    <header>
      <h1>Zlecenia</h1>
      <Select label="Status" name="status" options={STATUS} value={status} empty="Wszystkie"
        onChange={v => setParams(v ? { status: v } : {})} />
      {office && !adding && <button onClick={() => setAdding(true)}>Nowe zlecenie</button>}
    </header>
    {adding && office && <NewOrder clientId={params.get('klient')} deviceId={params.get('urzadzenie')} onCancel={() => setAdding(false)} />}
    <ErrorText>{error}</ErrorText>
    {data && <OrderTable orders={data} />}
  </>
}

export function OrderTable({ orders }: { orders: Order[] }) {
  return (
    <Table head={['Numer', 'Klient', 'Opis', 'Rodzaj', 'Technik', 'Termin', 'Status']} empty="Brak zleceń.">
      {orders.map(o => (
        <tr key={o.id}>
          <td><Link to={`/zlecenia/${o.id}`}>{orderNo(o.id)}</Link></td>
          <td>{o.client.name}</td>
          <td className="clip">{o.urgent && <span className="badge urgent">Pilne</span>} {o.description}</td>
          <td>{TYPE[o.type]}</td>
          <td>{o.technician?.fullName ?? '-'}</td>
          <td>{dateTime(o.startsAt)}</td>
          <td><Status value={o.status} /></td>
        </tr>
      ))}
    </Table>
  )
}

function NewOrder({ clientId, deviceId, onCancel }: { clientId: string | null; deviceId: string | null; onCancel: () => void }) {
  const clients = useData<Client[]>('/clients')
  const [client, setClient] = useState(clientId ?? '')
  const action = useAction()
  const navigate = useNavigate()
  if (!clients.data) return <ErrorText>{clients.error}</ErrorText>
  return (
    <form className="card grid" onSubmit={e => {
      e.preventDefault()
      const body = { ...orderBody(e.currentTarget), clientId: Number(client) }
      action.run(async () => navigate(`/zlecenia/${(await api<Order>('/orders', 'POST', body)).id}`))
    }}>
      <label>Klient
        <select value={client} onChange={e => setClient(e.target.value)} required>
          <option value="">Wybierz</option>
          {clients.data.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {client && <OrderFields key={client} clientId={Number(client)} deviceId={client === clientId ? Number(deviceId) : null}
        type={deviceId ? 'INSPECTION' : 'REPAIR'} description={deviceId ? 'Przegląd okresowy' : ''} />}
      <ErrorText>{action.error}</ErrorText>
      <div className="actions">
        <button disabled={action.busy || !client}>Utwórz</button>
        <button type="button" className="plain" onClick={onCancel}>Anuluj</button>
      </div>
    </form>
  )
}
