import { useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  api, CATEGORY, dateTime, deviceName, formValues, orderNo, TYPE, useAction, useData, type Order, type User,
} from '../api'
import { ErrorText, Field, Select, Status } from '../ui'
import OrderFields, { orderBody } from './OrderFields'
import Quotes from './Quotes'

export default function OrderPage({ office }: { office: boolean }) {
  const { id } = useParams()
  const { data: o, error, reload } = useData<Order>(`/orders/${id}`)
  const [mode, setMode] = useState<'edit' | 'schedule' | 'complete'>()
  const action = useAction()
  if (!o) return <ErrorText>{error}</ErrorText>

  const act = (path: string, method = 'POST', body?: unknown) => action.run(async () => {
    await api(`/orders/${o.id}${path}`, method, body)
    setMode(undefined)
    reload()
  })
  const planning = ['NEW', 'PROPOSED', 'CONFIRMED'].includes(o.status)

  return <>
    <header>
      <h1>{orderNo(o.id)}</h1>
      <Status value={o.status} />
      {o.urgent && <span className="badge urgent">Pilne</span>}
    </header>

    <section className="card">
      <dl>
        <dt>Klient</dt><dd>{office ? <Link to={`/klienci/${o.client.id}`}>{o.client.name}</Link> : o.client.name}</dd>
        <dt>Telefon</dt><dd>{o.client.phone ? <a href={`tel:${o.client.phone}`}>{o.client.phone}</a> : '-'}</dd>
        <dt>Adres</dt><dd>{o.client.address ?? '-'}</dd>
        <dt>Urządzenie</dt><dd>{o.device ? [deviceName(o.device), o.device.location, o.device.serialNumber].filter(Boolean).join(', ') : '-'}</dd>
        <dt>Zakres</dt><dd>{TYPE[o.type]}, {CATEGORY[o.category].toLowerCase()}</dd>
        <dt>Opis</dt><dd className="pre">{o.description}</dd>
        <dt>Technik</dt><dd>{o.technician?.fullName ?? 'Brak wolnego technika z tą kompetencją'}</dd>
        <dt>Termin</dt><dd>{o.startsAt ? `${dateTime(o.startsAt)} - ${o.endsAt!.slice(11, 16)}` : '-'}</dd>
        {o.workDone && <><dt>Wykonane prace</dt><dd className="pre">{o.workDone}</dd></>}
      </dl>
      <ErrorText>{action.error}</ErrorText>
      {!mode && <div className="actions">
        {office && o.status === 'PROPOSED' && <button disabled={action.busy} onClick={() => act('/confirm')}>Zatwierdź i powiadom</button>}
        {o.status === 'CONFIRMED' && <button disabled={action.busy} onClick={() => act('/start')}>Rozpocznij serwis</button>}
        {o.status === 'IN_PROGRESS' && <button onClick={() => setMode('complete')}>Zakończ serwis</button>}
        {o.status === 'DONE' && <a className="button" href={`/api/orders/${o.id}/protocol`} target="_blank" rel="noreferrer">Protokół PDF</a>}
        {office && planning && <button className="plain" onClick={() => setMode('schedule')}>Zmień termin</button>}
        {office && (o.status === 'NEW' || o.status === 'PROPOSED') &&
          <button className="plain" disabled={action.busy} onClick={() => act('/propose')}>Zaproponuj ponownie</button>}
        {office && (planning || o.status === 'IN_PROGRESS') && <button className="plain" onClick={() => setMode('edit')}>Edytuj</button>}
        {office && planning && <button className="plain danger" disabled={action.busy}
          onClick={() => confirm('Anulować zlecenie?') && act('/cancel')}>Anuluj zlecenie</button>}
      </div>}

      {mode === 'schedule' && <Schedule order={o} busy={action.busy} onSave={b => act('/schedule', 'POST', b)} onCancel={() => setMode(undefined)} />}
      {mode === 'edit' && (
        <form className="grid" onSubmit={e => { e.preventDefault(); act('', 'PUT', { ...orderBody(e.currentTarget), clientId: o.client.id }) }}>
          <OrderFields clientId={o.client.id} deviceId={o.device?.id} category={o.category} type={o.type}
            urgent={o.urgent} description={o.description} />
          <Buttons busy={action.busy} label="Zapisz" onCancel={() => setMode(undefined)} />
        </form>
      )}
      {mode === 'complete' && (
        <form className="grid" onSubmit={e => { e.preventDefault(); act('/complete', 'POST', formValues(e.currentTarget)) }}>
          <label className="wide">Wykonane prace<textarea name="workDone" rows={5} required autoFocus /></label>
          <Buttons busy={action.busy} label="Zakończ i utwórz protokół" onCancel={() => setMode(undefined)} />
        </form>
      )}
    </section>
    {office && <Quotes orderId={o.id} />}
  </>
}

function Schedule({ order, busy, onSave, onCancel }: {
  order: Order; busy: boolean; onSave: (body: unknown) => void; onCancel: () => void
}) {
  const { data, error } = useData<User[]>('/users/technicians')
  if (!data) return <ErrorText>{error}</ErrorText>
  return (
    <form className="grid" onSubmit={e => {
      e.preventDefault()
      const v = formValues(e.currentTarget)
      onSave({ technicianId: Number(v.technicianId), startsAt: `${v.day}T${v.from}`, endsAt: `${v.day}T${v.to}` })
    }}>
      <Select label="Technik" name="technicianId" value={order.technician?.id} options={Object.fromEntries(data.map(t =>
        [t.id, t.skills.includes(order.category) ? t.fullName : `${t.fullName} (bez tej kompetencji)`]))} />
      <Field label="Dzień" name="day" type="date" defaultValue={order.startsAt?.slice(0, 10)} required />
      <Field label="Od" name="from" type="time" defaultValue={order.startsAt?.slice(11, 16)} required />
      <Field label="Do" name="to" type="time" defaultValue={order.endsAt?.slice(11, 16)} required />
      <Buttons busy={busy} label="Zapisz termin" onCancel={onCancel} />
    </form>
  )
}

const Buttons = ({ busy, label, onCancel }: { busy: boolean; label: string; onCancel: () => void }) => (
  <div className="actions">
    <button disabled={busy}>{label}</button>
    <button type="button" className="plain" onClick={onCancel}>Wróć</button>
  </div>
)
