import { useState } from 'react'
import { CATEGORY, deviceName, formValues, TYPE, useData, type Category, type Device, type OrderType } from '../api'
import { ErrorText, Select } from '../ui'

export function orderBody(form: HTMLFormElement) {
  const v = formValues(form)
  return {
    deviceId: v.deviceId ? Number(v.deviceId) : null, category: v.category, type: v.type,
    urgent: v.urgent === 'on', description: v.description,
  }
}

/** Pola wspólne dla nowego i edytowanego zlecenia. Wybór urządzenia ustala branżę. */
export default function OrderFields({ clientId, deviceId, category, type, urgent, description }: {
  clientId: number; deviceId?: number | null; category?: Category; type?: OrderType; urgent?: boolean; description?: string
}) {
  const devices = useData<Device[]>(`/clients/${clientId}/devices`)
  const [picked, setPicked] = useState(category)
  if (!devices.data) return <ErrorText>{devices.error}</ErrorText>
  const initial = devices.data.find(d => d.id === deviceId)
  return <>
    <Select label="Urządzenie" name="deviceId" empty="Nie wskazano" value={initial?.id}
      options={Object.fromEntries(devices.data.map(d => [d.id, [deviceName(d), d.location].filter(Boolean).join(', ')]))}
      onChange={id => setPicked(devices.data!.find(d => d.id === Number(id))?.category ?? picked)} />
    <label>Branża
      <select name="category" value={picked ?? initial?.category ?? 'HVAC'} onChange={e => setPicked(e.target.value as Category)}>
        {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </label>
    <Select label="Rodzaj" name="type" options={TYPE} value={type ?? 'REPAIR'} />
    <label className="check"><input type="checkbox" name="urgent" defaultChecked={urgent} />Pilne</label>
    <label className="wide">Opis<textarea name="description" rows={3} defaultValue={description} required /></label>
  </>
}
