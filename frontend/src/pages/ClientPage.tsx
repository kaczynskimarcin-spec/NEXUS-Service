import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, CATEGORY, date, deviceName, formValues, useAction, useData, type Client, type Device, type Order } from '../api'
import { ErrorText, Field, Select, Table } from '../ui'
import { ClientForm } from './Clients'
import { OrderTable } from './Orders'

export default function ClientPage() {
  const { id } = useParams()
  const client = useData<Client>(`/clients/${id}`)
  const devices = useData<Device[]>(`/clients/${id}/devices`)
  const [history, setHistory] = useState('')
  const orders = useData<Order[]>(`/orders?clientId=${id}${history && `&deviceId=${history}`}`)
  const [editing, setEditing] = useState<'client' | 'new' | Device>()
  const action = useAction()
  const navigate = useNavigate()
  if (!client.data || !devices.data) return <ErrorText>{client.error || devices.error}</ErrorText>
  const c = client.data
  const close = () => setEditing(undefined)

  return <>
    <header>
      <h1>{c.name}</h1>
      <Link className="button" to={`/zlecenia?nowe&klient=${c.id}`}>Nowe zlecenie</Link>
      <button className="plain" onClick={() => setEditing('client')}>Edytuj</button>
      <button className="plain danger" onClick={() => confirm('Usunąć klienta?') &&
        action.run(async () => { await api(`/clients/${c.id}`, 'DELETE'); navigate('/klienci') })}>Usuń</button>
    </header>
    <ErrorText>{action.error}</ErrorText>
    {editing === 'client' ? <ClientForm client={c} onCancel={close}
      onSave={async b => { await api(`/clients/${c.id}`, 'PUT', b); close(); client.reload() }} /> : (
      <section className="card"><dl>
        <dt>E-mail</dt><dd>{c.email ?? '-'}</dd>
        <dt>Telefon</dt><dd>{c.phone ?? '-'}</dd>
        <dt>Adres</dt><dd>{c.address ?? '-'}</dd>
        {c.notes && <><dt>Notatki</dt><dd className="pre">{c.notes}</dd></>}
      </dl></section>
    )}

    <header><h2>Urządzenia</h2>{!editing && <button className="plain" onClick={() => setEditing('new')}>Dodaj urządzenie</button>}</header>
    {editing && editing !== 'client' && (
      <DeviceForm key={editing === 'new' ? 'new' : editing.id} device={editing === 'new' ? undefined : editing} onCancel={close} onSave={async b => {
        await (editing === 'new' ? api(`/clients/${c.id}/devices`, 'POST', b) : api(`/devices/${editing.id}`, 'PUT', b))
        close()
        devices.reload()
      }} />
    )}
    <Table head={['Urządzenie', 'Branża', 'Nr seryjny', 'Lokalizacja', 'Montaż', 'Kolejny przegląd', '']} empty="Brak urządzeń.">
      {devices.data.map(d => (
        <tr key={d.id}>
          <td>{deviceName(d)}</td><td>{CATEGORY[d.category]}</td><td>{d.serialNumber ?? '-'}</td><td>{d.location ?? '-'}</td>
          <td>{date(d.installedOn)}</td><td>{date(d.nextInspectionOn)}</td>
          <td className="actions">
            <button className="plain" onClick={() => setEditing(d)}>Edytuj</button>
            <button className="plain danger" onClick={() => confirm('Usunąć urządzenie?') &&
              action.run(async () => { await api(`/devices/${d.id}`, 'DELETE'); devices.reload() })}>Usuń</button>
          </td>
        </tr>
      ))}
    </Table>

    <header>
      <h2>Historia zleceń</h2>
      <Select label="Urządzenie" name="history" empty="Wszystkie" onChange={setHistory}
        options={Object.fromEntries(devices.data.map(d => [d.id, deviceName(d)]))} />
    </header>
    <ErrorText>{orders.error}</ErrorText>
    {orders.data && <OrderTable orders={orders.data} />}
  </>
}

function DeviceForm({ device: d, onSave, onCancel }: {
  device?: Device; onSave: (body: unknown) => Promise<unknown>; onCancel: () => void
}) {
  const action = useAction()
  return (
    <form className="card grid" onSubmit={e => { e.preventDefault(); const v = formValues(e.currentTarget); action.run(() => onSave(v)) }}>
      <Select label="Branża" name="category" options={CATEGORY} value={d?.category ?? 'HVAC'} />
      <Field label="Producent" name="manufacturer" defaultValue={d?.manufacturer} required />
      <Field label="Model" name="model" defaultValue={d?.model ?? ''} />
      <Field label="Nr seryjny" name="serialNumber" defaultValue={d?.serialNumber ?? ''} />
      <Field label="Lokalizacja" name="location" defaultValue={d?.location ?? ''} />
      <Field label="Data montażu" name="installedOn" type="date" defaultValue={d?.installedOn ?? ''} />
      <Field label="Przegląd co ile miesięcy" name="inspectionIntervalMonths" type="number" min={1} max={120} defaultValue={d?.inspectionIntervalMonths ?? ''} />
      <Field label="Kolejny przegląd" name="nextInspectionOn" type="date" defaultValue={d?.nextInspectionOn ?? ''} />
      <ErrorText>{action.error}</ErrorText>
      <div className="actions">
        <button disabled={action.busy}>Zapisz</button>
        <button type="button" className="plain" onClick={onCancel}>Anuluj</button>
      </div>
    </form>
  )
}
