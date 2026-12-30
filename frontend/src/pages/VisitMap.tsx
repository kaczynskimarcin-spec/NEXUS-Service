import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { LngLatBounds, Map as MapView, Marker, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { isoDay, TYPE, useData, type Order } from '../api'
import { ErrorText } from '../ui'

setWorkerUrl(workerUrl)

/** Kolory podkładu dopasowane do aplikacji. */
const FILL: Record<string, string> = {
  background: '#f1f0f6', landuse_residential: '#eae8f1', building: '#e3e0ec', park: '#cdeccf', landcover_wood: '#d3ecd5', water: '#a9cff8',
}
const LINE: Record<string, string> = {
  waterway: '#a9cff8', highway_path: '#ffffff', highway_minor: '#ffffff', highway_major_casing: '#dad6e6', highway_major_inner: '#ffffff',
  highway_motorway_casing: '#cfc9e0', highway_motorway_inner: '#ffffff', highway_motorway_bridge_casing: '#cfc9e0', highway_motorway_bridge_inner: '#ffffff',
}

function paint(m: MapView) {
  for (const layer of m.getStyle().layers) {
    if (layer.type === 'background' && FILL[layer.id]) m.setPaintProperty(layer.id, 'background-color', FILL[layer.id])
    if (layer.type === 'fill' && FILL[layer.id]) m.setPaintProperty(layer.id, 'fill-color', FILL[layer.id])
    if (layer.type === 'line' && LINE[layer.id]) m.setPaintProperty(layer.id, 'line-color', LINE[layer.id])
    if (layer.type === 'symbol' && layer.id.startsWith('label_')) {
      m.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:pl'], ['get', 'name']])
      m.setPaintProperty(layer.id, 'text-color', '#5a5470')
    }
  }
}

/** Wizyty z dnia wybranego w harmonogramie, jedna pinezka na klienta. */
export default function VisitMap({ day, version }: { day: Date; version: number }) {
  const iso = isoDay(day)
  const { data, error, reload } = useData<Order[]>(`/orders?from=${iso}&to=${iso}`)
  useEffect(reload, [version, reload])
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<MapView>(null)
  const [failed, setFailed] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    let m: MapView
    try {
      m = new MapView({
        container: element.current!, style: 'https://tiles.openfreemap.org/styles/positron',
        center: [19.4, 52.1], zoom: 5.3, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false,
        attributionControl: { compact: true },
        locale: {
          'NavigationControl.ZoomIn': 'Przybliż', 'NavigationControl.ZoomOut': 'Oddal', 'Popup.Close': 'Zamknij',
          'AttributionControl.ToggleAttribution': 'Źródło mapy',
          'CooperativeGesturesHandler.WindowsHelpText': 'Aby przybliżyć, przytrzymaj Ctrl i przewiń',
          'CooperativeGesturesHandler.MacHelpText': 'Aby przybliżyć, przytrzymaj ⌘ i przewiń',
          'CooperativeGesturesHandler.MobileHelpText': 'Przesuwaj mapę dwoma palcami',
        },
      })
    } catch { // przeglądarka bez WebGL
      setFailed(true)
      return
    }
    m.touchZoomRotate.disableRotation()
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    m.once('style.load', () => paint(m))
    map.current = m
    return () => { map.current = null; m.remove() }
  }, [])

  const visits = (data ?? []).filter(o => o.technician && o.status !== 'CANCELLED')
    .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!))
  const missing = [...new Map(visits.filter(o => o.client.latitude === null).map(o => [o.client.id, o.client])).values()]
  // pinezki rysujemy ponownie tylko przy zmianie wizyt, żeby odświeżanie nie przesuwało mapy
  const key = JSON.stringify(visits.map(o => [o.id, o.status, o.startsAt, o.technician!.id, o.client.latitude, o.client.longitude]))

  useEffect(() => {
    const m = map.current
    if (!m) return
    const markers: Marker[] = []
    const bounds = new LngLatBounds()
    for (const orders of Map.groupBy(visits.filter(o => o.client.latitude !== null), o => o.client.id).values()) {
      const [first] = orders
      const point: [number, number] = [first.client.longitude!, first.client.latitude!]
      bounds.extend(point)
      const popup = document.createElement('div')
      const title = document.createElement('strong')
      title.textContent = first.client.name
      popup.append(title)
      for (const o of orders) {
        const link = document.createElement('a')
        link.href = `/zlecenia/${o.id}`
        link.textContent = `${o.startsAt!.slice(11, 16)} ${TYPE[o.type]}, ${o.technician!.fullName}`
        link.onclick = e => { e.preventDefault(); navigate(link.pathname) }
        popup.append(link)
      }
      const pin = document.createElement('button')
      pin.className = `pin ${first.type} ${first.status}`
      pin.textContent = first.startsAt!.slice(11, 16) + (orders.length > 1 ? ` +${orders.length - 1}` : '')
      markers.push(new Marker({ element: pin, anchor: 'bottom', offset: [0, -7] }).setLngLat(point)
        .setPopup(new Popup({ anchor: 'bottom', offset: 46, maxWidth: '280px' }).setDOMContent(popup)).addTo(m))
      pin.addEventListener('click', () => m.easeTo({ center: point, offset: [0, 40] }))
      pin.setAttribute('aria-label', `${first.client.name}, ${pin.textContent}`)
    }
    if (markers.length) m.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 0 })
    return () => markers.forEach(x => x.remove())
  }, [key])

  return (
    <section className="card">
      <header>
        <h2>Mapa wizyt</h2>
        <span className="muted">{day.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'long' })}</span>
      </header>
      <ErrorText>{error || (failed && 'Ta przeglądarka nie potrafi wyświetlić mapy.')}</ErrorText>
      {data && visits.length === 0 && <p className="muted">Brak wizyt w tym dniu.</p>}
      {missing.length > 0 && <p className="muted">
        Bez położenia na mapie: {missing.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link to={`/klienci/${c.id}`}>{c.name}</Link></span>)}.
        {' '}Nowe adresy pojawiają się po około minucie. Jeśli punktu nadal nie ma, sprawdź adres.
      </p>}
      {!failed && <div className="map" ref={element} />}
    </section>
  )
}
