import { useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { isoDay, TYPE, useData, type Order } from '../api'
import { ErrorText } from '../ui'

/** Wizyty z dnia wybranego w harmonogramie, jedna pinezka na klienta. */
export default function VisitMap({ day, version }: { day: Date; version: number }) {
  const iso = isoDay(day)
  const { data, error, reload } = useData<Order[]>(`/orders?from=${iso}&to=${iso}`)
  useEffect(reload, [version, reload])
  const element = useRef<HTMLDivElement>(null)
  const layer = useRef<L.LayerGroup>(null)
  const map = useRef<L.Map>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const m = new L.Map(element.current!, { scrollWheelZoom: false }).setView([52.1, 19.4], 6)
    new L.TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    map.current = m
    layer.current = new L.LayerGroup().addTo(m)
    return () => { m.remove() }
  }, [])

  const visits = (data ?? []).filter(o => o.technician && o.status !== 'CANCELLED')
    .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!))
  const missing = [...new Map(visits.filter(o => o.client.latitude === null).map(o => [o.client.id, o.client])).values()]
  // pinezki rysujemy ponownie tylko przy zmianie wizyt, żeby odświeżanie nie przesuwało mapy
  const key = JSON.stringify(visits.map(o => [o.id, o.status, o.startsAt, o.technician!.id, o.client.latitude, o.client.longitude]))

  useEffect(() => {
    layer.current!.clearLayers()
    const byClient = Map.groupBy(visits.filter(o => o.client.latitude !== null), o => o.client.id)
    const points: [number, number][] = []
    for (const orders of byClient.values()) {
      const c = orders[0].client
      const point: [number, number] = [c.latitude!, c.longitude!]
      points.push(point)
      const popup = document.createElement('div')
      const title = document.createElement('strong')
      title.textContent = c.name
      popup.append(title)
      for (const o of orders) {
        const link = document.createElement('a')
        link.href = `/zlecenia/${o.id}`
        link.textContent = `${o.startsAt!.slice(11, 16)} ${TYPE[o.type]}, ${o.technician!.fullName}`
        link.onclick = e => { e.preventDefault(); navigate(link.pathname) }
        popup.append(link)
      }
      new L.Marker(point, {
        title: c.name, alt: c.name,
        icon: new L.DivIcon({
          className: `pin ${orders[0].type} ${orders[0].status}`, iconSize: [72, 30], iconAnchor: [36, 36], popupAnchor: [0, -34],
          html: orders[0].startsAt!.slice(11, 16) + (orders.length > 1 ? ` +${orders.length - 1}` : ''),
        }),
      }).bindPopup(popup).addTo(layer.current!)
    }
    if (points.length) map.current!.fitBounds(points, { padding: [50, 50], maxZoom: 14 })
  }, [key])

  return (
    <section className="card">
      <header>
        <h2>Mapa wizyt</h2>
        <span className="muted">{day.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'long' })}</span>
      </header>
      <ErrorText>{error}</ErrorText>
      {data && visits.length === 0 && <p className="muted">Brak wizyt w tym dniu.</p>}
      {missing.length > 0 && <p className="muted">
        Bez położenia na mapie: {missing.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link to={`/klienci/${c.id}`}>{c.name}</Link></span>)}.
        {' '}Nowe adresy pojawiają się po około minucie. Jeśli punktu nadal nie ma, sprawdź adres.
      </p>}
      <div className="map" ref={element} />
    </section>
  )
}
