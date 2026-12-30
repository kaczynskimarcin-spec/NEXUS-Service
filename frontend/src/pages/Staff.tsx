import { useState } from 'react'
import { api, CATEGORY, date, formValues, isoDay, ROLE, useAction, useData, type Absence, type Category, type User } from '../api'
import { ErrorText, Field, Select, Table } from '../ui'

/** Konta edytuje administrator, koordynator widzi techników i zarządza nieobecnościami. */
export default function Staff({ admin }: { admin: boolean }) {
  const users = useData<User[]>(admin ? '/users' : '/users/technicians')
  const absences = useData<Absence[]>('/absences')
  const [editing, setEditing] = useState<User | 'new'>()
  const action = useAction()
  if (!users.data || !absences.data) return <ErrorText>{users.error || absences.error}</ErrorText>
  const technicians = users.data.filter(u => u.role === 'TECHNICIAN' && u.active)
  const names = Object.fromEntries(users.data.map(u => [u.id, u.fullName]))
  const close = () => setEditing(undefined)

  return <>
    <header><h1>Pracownicy</h1>{admin && !editing && <button onClick={() => setEditing('new')}>Dodaj pracownika</button>}</header>
    {editing && <UserForm key={editing === 'new' ? 'new' : editing.id} user={editing === 'new' ? undefined : editing} onCancel={close} onSave={async b => {
      await (editing === 'new' ? api('/users', 'POST', b) : api(`/users/${editing.id}`, 'PUT', b))
      close()
      users.reload()
    }} />}
    <Table head={['Imię i nazwisko', 'Rola', 'Kontakt', 'Kompetencje', 'Godziny pracy', '']} empty="Brak pracowników.">
      {users.data.map(u => (
        <tr key={u.id} className={u.active ? '' : 'muted'}>
          <td>{u.fullName}{!u.active && ' (nieaktywne konto)'}</td><td>{ROLE[u.role]}</td>
          <td>{[u.email, u.phone].filter(Boolean).join(', ')}</td>
          <td>{u.skills.map(s => CATEGORY[s]).join(', ') || '-'}</td>
          <td>{u.role === 'TECHNICIAN' ? `${u.workStart.slice(0, 5)} - ${u.workEnd.slice(0, 5)}` : '-'}</td>
          <td>{admin && <button className="plain" onClick={() => setEditing(u)}>Edytuj</button>}</td>
        </tr>
      ))}
    </Table>

    <h2>Nieobecności</h2>
    <ErrorText>{action.error}</ErrorText>
    {technicians.length > 0 && (
      <form className="card grid" onSubmit={e => {
        e.preventDefault()
        const v = formValues(e.currentTarget)
        action.run(async () => { await api('/absences', 'POST', { ...v, userId: Number(v.userId) }); absences.reload() })
      }}>
        <Select label="Technik" name="userId" options={Object.fromEntries(technicians.map(t => [t.id, t.fullName]))} value={technicians[0].id} />
        <Field label="Od" name="startsOn" type="date" defaultValue={isoDay(new Date())} required />
        <Field label="Do" name="endsOn" type="date" defaultValue={isoDay(new Date())} required />
        <div className="actions"><button disabled={action.busy}>Dodaj nieobecność</button></div>
      </form>
    )}
    <Table head={['Technik', 'Od', 'Do', '']} empty="Brak zaplanowanych nieobecności.">
      {absences.data.map(a => (
        <tr key={a.id}><td>{names[a.userId] ?? '-'}</td><td>{date(a.startsOn)}</td><td>{date(a.endsOn)}</td>
          <td><button className="plain danger" disabled={action.busy} onClick={() =>
            action.run(async () => { await api(`/absences/${a.id}`, 'DELETE'); absences.reload() })}>Usuń</button></td></tr>
      ))}
    </Table>
  </>
}

function UserForm({ user: u, onSave, onCancel }: { user?: User; onSave: (body: unknown) => Promise<unknown>; onCancel: () => void }) {
  const action = useAction()
  const [role, setRole] = useState<string>(u?.role ?? 'TECHNICIAN')
  const technician = role === 'TECHNICIAN'
  return (
    <form className="card grid" onSubmit={e => {
      e.preventDefault()
      const { active, skills: _, ...v } = formValues(e.currentTarget)
      const skills = new FormData(e.currentTarget).getAll('skills') as Category[]
      action.run(() => onSave({
        workStart: u?.workStart ?? '08:00', workEnd: u?.workEnd ?? '16:00', ...v, skills, active: !u || active === 'on',
      }))
    }}>
      <Field label="Imię i nazwisko" name="fullName" defaultValue={u?.fullName} required autoFocus />
      <Field label="E-mail (login)" name="email" type="email" defaultValue={u?.email} required />
      <Field label="Telefon" name="phone" type="tel" defaultValue={u?.phone ?? ''} />
      <Field label={u ? 'Nowe hasło (puste: bez zmian)' : 'Hasło (min. 10 znaków)'} name="password" type="password"
        minLength={10} maxLength={72} autoComplete="new-password" required={!u} />
      <Select label="Rola" name="role" options={ROLE} value={role} onChange={setRole} />
      {technician && <>
        <Field label="Praca od" name="workStart" type="time" defaultValue={u?.workStart.slice(0, 5) ?? '08:00'} required />
        <Field label="Praca do" name="workEnd" type="time" defaultValue={u?.workEnd.slice(0, 5) ?? '16:00'} required />
        <fieldset className="wide"><legend>Kompetencje</legend>
          {Object.entries(CATEGORY).map(([k, v]) => (
            <label className="check" key={k}><input type="checkbox" name="skills" value={k} defaultChecked={u?.skills.includes(k as Category)} />{v}</label>
          ))}
        </fieldset>
      </>}
      {u && <label className="check"><input type="checkbox" name="active" defaultChecked={u.active} />Konto aktywne</label>}
      <ErrorText>{action.error}</ErrorText>
      <div className="actions">
        <button disabled={action.busy}>Zapisz</button>
        <button type="button" className="plain" onClick={onCancel}>Anuluj</button>
      </div>
    </form>
  )
}
