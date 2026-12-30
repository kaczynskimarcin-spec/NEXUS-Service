import { useCallback, useEffect, useState } from 'react'

export type Category = 'HVAC' | 'ALARM' | 'PV' | 'ELECTRICAL' | 'HEAT_PUMP' | 'OTHER'
export type OrderType = 'REPAIR' | 'INSPECTION' | 'INSTALLATION'
export type OrderStatus = 'NEW' | 'PROPOSED' | 'CONFIRMED' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED'
export type Role = 'ADMIN' | 'COORDINATOR' | 'TECHNICIAN'

export interface User {
  id: number; email: string; fullName: string; phone: string | null; role: Role; active: boolean
  workStart: string; workEnd: string; skills: Category[]
}
export interface Absence { id: number; userId: number; startsOn: string; endsOn: string }
export interface Client {
  id: number; name: string; email: string | null; phone: string | null; address: string | null; notes: string | null
  latitude: number | null; longitude: number | null
}
export interface Device {
  id: number; client: Client; category: Category; manufacturer: string; model: string | null
  serialNumber: string | null; location: string | null; installedOn: string | null
  inspectionIntervalMonths: number | null; nextInspectionOn: string | null; reminderSentFor: string | null
}
export interface Order {
  id: number; client: Client; device: Device | null; category: Category; type: OrderType; urgent: boolean
  description: string; status: OrderStatus; technician: User | null; startsAt: string | null; endsAt: string | null
  workDone: string | null; createdAt: string; startedAt: string | null; completedAt: string | null
}
export interface Dashboard {
  totals: {
    toConfirm: number; active: number; doneLast30Days: number; avgHoursToComplete: number | null
    emailsToHandle: number; quotesWaiting: number; inspectionsDue: number; unsentNotifications: number
  }
  technicians: { name: string; done: number; avgVisitHours: number | null; planned: number }[]
}
export interface Email {
  id: number; sender: string; subject: string; body: string; receivedAt: string
  status: 'NEW' | 'PROCESSED' | 'IGNORED' | 'FAILED'; error: string | null; orderId: number | null
}
export interface QuoteItem { name: string; quantity: number; unitPrice: number; vatRate: number }
export type QuoteStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED'
export interface Quote { id: number; status: QuoteStatus; token: string; items: QuoteItem[]; net: number; gross: number }

export const CATEGORY: Record<Category, string> = {
  HVAC: 'Klimatyzacja i wentylacja', ALARM: 'Alarmy i monitoring', PV: 'Fotowoltaika',
  ELECTRICAL: 'Instalacje elektryczne', HEAT_PUMP: 'Pompy ciepła', OTHER: 'Inne',
}
export const TYPE: Record<OrderType, string> = { REPAIR: 'Naprawa', INSPECTION: 'Przegląd', INSTALLATION: 'Montaż' }
export const STATUS: Record<OrderStatus, string> = {
  NEW: 'Nowe', PROPOSED: 'Do zatwierdzenia', CONFIRMED: 'Zatwierdzone', IN_PROGRESS: 'W trakcie',
  DONE: 'Zakończone', CANCELLED: 'Anulowane',
}
export const ROLE: Record<Role, string> = { ADMIN: 'Administrator', COORDINATOR: 'Koordynator', TECHNICIAN: 'Technik' }
export const QUOTE_STATUS: Record<QuoteStatus, string> = {
  DRAFT: 'Szkic', SENT: 'Czeka na klienta', ACCEPTED: 'Zaakceptowana', REJECTED: 'Odrzucona',
}

export const orderNo = (id: number) => `ZL-${String(id).padStart(5, '0')}`
export const deviceName = (d: Device) => [d.manufacturer, d.model].filter(Boolean).join(' ')
export const money = (n: number) => n.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' })
export const dateTime = (s: string | null) =>
  s ? new Date(s).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }) : '-'
export const date = (s: string | null) => (s ? new Date(`${s}T00:00`).toLocaleDateString('pl-PL') : '-')
/** Lokalna data w formacie RRRR-MM-DD (toISOString przesunęłoby ją do UTC). */
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  const csrf = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1]
  if (csrf) headers['X-XSRF-TOKEN'] = decodeURIComponent(csrf)
  if (body !== undefined && !(body instanceof URLSearchParams)) headers['Content-Type'] = 'application/json'
  const res = await fetch(`/api${path}`, {
    method, headers, body: body === undefined || body instanceof URLSearchParams ? body : JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) {
    let detail = ''
    try { detail = JSON.parse(text).detail } catch { /* odpowiedź bez treści */ }
    if (res.status === 401 && path !== '/auth/me' && path !== '/auth/login') location.assign('/')
    throw new ApiError(res.status, detail || `Błąd serwera (${res.status})`)
  }
  return (text ? JSON.parse(text) : undefined) as T
}

/** Pobiera dane i pozwala je odświeżyć po zmianie. Ścieżka null oznacza: nie pobieraj. */
export function useData<T>(path: string | null) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (path === null) return
    let current = true
    api<T>(path).then(
      d => { if (current) { setData(d); setError('') } },
      e => { if (current) setError(e.message) },
    )
    return () => { current = false }
  }, [path, version])
  const reload = useCallback(() => setVersion(v => v + 1), [])
  return { data, error, reload }
}

/** Wykonuje akcję, blokuje przycisk na czas jej trwania i zapamiętuje błąd do pokazania. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try { await action() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return { busy, error, run }
}

/** Wartości formularza; puste pola jako null. */
export function formValues(form: HTMLFormElement): Record<string, string | null> {
  return Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim() || null]))
}
