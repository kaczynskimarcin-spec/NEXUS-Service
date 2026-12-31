import type { InputHTMLAttributes, ReactNode } from 'react'
import { STATUS, type OrderStatus } from './api'

export function Field({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return <label>{label}<input {...input} /></label>
}

export function Select({ label, name, options, value, empty, onChange }: {
  label: string; name: string; options: Record<string, string>; value?: string | number | null; empty?: string
  onChange?: (value: string) => void
}) {
  return (
    <label>{label}
      <select name={name} defaultValue={value ?? ''} onChange={e => onChange?.(e.target.value)}>
        {empty !== undefined && <option value="">{empty}</option>}
        {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </label>
  )
}

export const Status = ({ value }: { value: OrderStatus }) => <span className={`badge ${value}`}>{STATUS[value]}</span>

export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()

export const Avatar = ({ name }: { name: string }) => <span className="avatar" aria-hidden="true">{initials(name)}</span>

export const ErrorText = ({ children }: { children?: ReactNode }) =>
  children ? <p className="error" role="alert">{children}</p> : null

export function Table({ head, children, empty }: { head: string[]; children: ReactNode[]; empty: string }) {
  if (children.length === 0) return <p className="muted">{empty}</p>
  return (
    <div className="scroll">
      <table>
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
