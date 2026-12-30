import { useState } from 'react'
import { api, money, QUOTE_STATUS, useAction, useData, type Quote, type QuoteItem } from '../api'
import { ErrorText } from '../ui'

export default function Quotes({ orderId }: { orderId: number }) {
  const { data, error, reload } = useData<Quote[]>(`/orders/${orderId}/quotes`)
  const [editing, setEditing] = useState<Quote | 'new'>()
  const action = useAction()
  if (!data) return <ErrorText>{error}</ErrorText>
  return <>
    <header><h2>Wyceny</h2>{!editing && <button className="plain" onClick={() => setEditing('new')}>Nowa wycena</button>}</header>
    {editing && <QuoteForm initial={editing === 'new' ? [] : editing.items} onCancel={() => setEditing(undefined)}
      onSave={async items => {
        await (editing === 'new' ? api(`/orders/${orderId}/quotes`, 'POST', { items }) : api(`/quotes/${editing.id}`, 'PUT', { items }))
        setEditing(undefined)
        reload()
      }} />}
    <ErrorText>{action.error}</ErrorText>
    {data.length === 0 && !editing && <p className="muted">Brak wycen.</p>}
    {!editing && data.map(q => (
      <section className="card" key={q.id}>
        <strong>{QUOTE_STATUS[q.status]}</strong>
        <QuoteTable quote={q} />
        {q.status === 'DRAFT' && <div className="actions">
          <button disabled={action.busy} onClick={() => action.run(async () => { await api(`/quotes/${q.id}/send`, 'POST'); reload() })}>Wyślij klientowi</button>
          <button className="plain" onClick={() => setEditing(q)}>Edytuj</button>
        </div>}
      </section>
    ))}
  </>
}

export function QuoteTable({ quote }: { quote: Pick<Quote, 'items' | 'net' | 'gross'> }) {
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>Pozycja</th><th>Ilość</th><th>Cena netto</th><th>VAT</th></tr></thead>
        <tbody>{quote.items.map((i, n) => (
          <tr key={n}><td>{i.name}</td><td>{i.quantity.toLocaleString('pl-PL')}</td><td>{money(i.unitPrice)}</td><td>{i.vatRate}%</td></tr>
        ))}</tbody>
        <tfoot><tr><td colSpan={4}>Netto {money(quote.net)}, <strong>brutto {money(quote.gross)}</strong></td></tr></tfoot>
      </table>
    </div>
  )
}

const EMPTY: QuoteItem = { name: '', quantity: 1, unitPrice: 0, vatRate: 23 }

function QuoteForm({ initial, onSave, onCancel }: {
  initial: QuoteItem[]; onSave: (items: QuoteItem[]) => Promise<void>; onCancel: () => void
}) {
  const [items, setItems] = useState(() => (initial.length ? initial : [EMPTY]).map((item, key) => ({ key, item })))
  const action = useAction()
  return (
    <form className="card" onSubmit={e => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      const col = (name: string) => f.getAll(name).map(String)
      const [names, quantities, prices, vats] = ['name', 'quantity', 'unitPrice', 'vatRate'].map(col)
      action.run(() => onSave(names.map((name, i) => ({
        name, quantity: Number(quantities[i]), unitPrice: Number(prices[i]), vatRate: Number(vats[i]),
      }))))
    }}>
      {items.map(({ key, item }) => (
        <div className="item" key={key}>
          <label>Pozycja<input name="name" defaultValue={item.name} required /></label>
          <label>Ilość<input name="quantity" type="number" min="0.01" step="0.01" defaultValue={item.quantity} required /></label>
          <label>Cena netto<input name="unitPrice" type="number" min="0" step="0.01" defaultValue={item.unitPrice} required /></label>
          <label>VAT<select name="vatRate" defaultValue={item.vatRate}>{[23, 8, 5, 0].map(v => <option key={v} value={v}>{v}%</option>)}</select></label>
          <button type="button" className="plain" disabled={items.length === 1}
            onClick={() => setItems(items.filter(i => i.key !== key))}>Usuń</button>
        </div>
      ))}
      <ErrorText>{action.error}</ErrorText>
      <div className="actions">
        <button disabled={action.busy}>Zapisz szkic</button>
        <button type="button" className="plain" onClick={() => setItems([...items, { key: items.at(-1)!.key + 1, item: EMPTY }])}>Dodaj pozycję</button>
        <button type="button" className="plain" onClick={onCancel}>Anuluj</button>
      </div>
    </form>
  )
}
