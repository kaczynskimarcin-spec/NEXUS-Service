import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { LngLatBounds, Map as MapView, Marker, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { CATEGORY, isoDay, STATUS, TYPE, useData, type Order } from '../api'
import { ErrorText, initials } from '../ui'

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

/** Odstęp dymka od punktu, tak żeby nie zasłaniał pinezki. */
const OFFSET = {
  top: [0, 8], 'top-left': [0, 8], 'top-right': [0, 8], bottom: [0, -48], 'bottom-left': [0, -48], 'bottom-right': [0, -48],
  left: [62, -25], right: [-62, -25], center: [0, 0],
} satisfies Record<string, [number, number]>

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const e = document.createElement(tag)
  e.className = className
  e.textContent = text
  return e
}

/** Treść dymka: technik z podstawowymi danymi i jego wizyty u klienta. */
function details(orders: Order[], when: (o: Order) => string, open: (path: string) => void) {
  const card = el('div', 'visit-card')
  for (const own of Map.groupBy(orders, o => o.technician!.id).values()) {
    const t = own[0].technician!
    const person = el('div', 'line')
    const about = el('div')
    about.append(el('strong', '', t.fullName))
    if (t.phone) {
      const phone = el('a', '', t.phone)
      phone.href = `tel:${t.phone.replace(/[^+\d]/g, '')}`
      about.append(phone)
    }
    person.append(el('span', 'avatar', initials(t.fullName)), about)
    card.append(person, el('small', '', `${t.skills.map(s => CATEGORY[s]).join(', ')}${t.skills.length ? ', ' : ''}praca ${t.workStart.slice(0, 5)} - ${t.workEnd.slice(0, 5)}`))
    for (const o of own) {
      const link = el('a', 'to-order', `${when(o)} - ${o.endsAt!.slice(11, 16)}, ${TYPE[o.type].toLowerCase()}`)
      link.href = `/zlecenia/${o.id}`
      link.onclick = e => { e.preventDefault(); open(link.pathname) }
      card.append(link, el('small', '', STATUS[o.status]))
    }
  }
  const { name, address } = orders[0].client
  card.append(el('strong', 'place', name), el('small', '', address ?? ''))
  return card
}

/** Wizyty od dnia wybranego w harmonogramie, jedna pinezka na klienta. */
export default function VisitMap({ day, version }: { day: Date; version: number }) {
  const [week, setWeek] = useState(true)
  const iso = isoDay(day)
  const to = week ? isoDay(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 6)) : iso
  const { data, error, reload } = useData<Order[]>(`/orders?from=${iso}&to=${to}`)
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
    // na wąskim ekranie podpis źródeł zasłania pinezki, więc po wczytaniu zwija się do ikony
    m.once('idle', () => {
      const source = m.getContainer().querySelector('.maplibregl-ctrl-attrib')
      if (m.getContainer().clientWidth < 600 && source) {
        source.classList.remove('maplibregl-compact-show')
        source.removeAttribute('open')
      }
    })
    map.current = m
    return () => { map.current = null; m.remove() }
  }, [])

  const visits = (data ?? []).filter(o => o.technician && o.status !== 'CANCELLED')
    .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!))
  const missing = [...new Map(visits.filter(o => o.client.latitude === null).map(o => [o.client.id, o.client])).values()]
  /** Godzina, a przy innym dniu niż wybrany także data. */
  const when = (o: Order) => (o.startsAt!.slice(0, 10) === iso ? ''
    : new Date(o.startsAt!).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric' }) + ', ') + o.startsAt!.slice(11, 16)
  // pinezki rysujemy ponownie tylko przy zmianie wizyt, żeby odświeżanie nie przesuwało mapy
  const key = JSON.stringify([iso, visits.map(o => [o.id, o.type, o.status, o.startsAt, o.endsAt, o.technician, o.client])])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const markers: Marker[] = []
    const popups: Popup[] = []
    const hide = () => popups.forEach(p => p.remove())
    const background = (e: { originalEvent: Event }) => { if (!(e.originalEvent.target as Element).closest('.pin')) hide() }
    m.on('click', background)
    const bounds = new LngLatBounds()
    for (const orders of Map.groupBy(visits.filter(o => o.client.latitude !== null), o => o.client.id).values()) {
      const [first] = orders
      const point: [number, number] = [first.client.longitude!, first.client.latitude!]
      bounds.extend(point)
      const pin = el('button', `pin ${first.type} ${first.status}`, when(first) + (orders.length > 1 ? ` +${orders.length - 1}` : ''))
      pin.setAttribute('aria-label', `${first.client.name}, ${pin.textContent}`)
      const card = details(orders, when, navigate)
      const popup = new Popup({ offset: OFFSET, maxWidth: '320px', closeOnClick: false, focusAfterOpen: false }).setLngLat(point).setDOMContent(card)
      // dymek zostaje, gdy kursor przechodzi z pinezki na dymek, żeby dało się kliknąć telefon lub zlecenie
      let timer = 0
      const open = () => {
        clearTimeout(timer)
        if (popup.isOpen()) return
        hide()
        popup.addTo(m)
      }
      const close = () => { timer = window.setTimeout(() => popup.remove(), 250) }
      for (const target of [pin, card] as HTMLElement[]) {
        target.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') open() })
        target.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') close() })
      }
      pin.addEventListener('click', () => { open(); m.easeTo({ center: point }) })
      popups.push(popup)
      markers.push(new Marker({ element: pin, anchor: 'bottom', offset: [0, -7] }).setLngLat(point).addTo(m))
    }
    if (markers.length) m.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 0 })
    return () => { m.off('click', background); hide(); markers.forEach(x => x.remove()) }
  }, [key])

  return (
    <section className="card">
      <header>
        <h2>Mapa wizyt</h2>
        <span className="muted">{week ? 'od ' : ''}{day.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })}</span>
        <button className="plain" aria-pressed={!week} onClick={() => setWeek(false)}>Ten dzień</button>
        <button className="plain" aria-pressed={week} onClick={() => setWeek(true)}>7 dni</button>
      </header>
      <ErrorText>{error || (failed && 'Ta przeglądarka nie potrafi wyświetlić mapy.')}</ErrorText>
      {data && visits.length === 0 && <p className="muted">{week ? 'Brak wizyt w tych dniach.' : 'Brak wizyt w tym dniu.'}</p>}
      {missing.length > 0 && <p className="muted">
        Bez położenia na mapie: {missing.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link to={`/klienci/${c.id}`}>{c.name}</Link></span>)}.
        {' '}Nowe adresy pojawiają się po około minucie. Jeśli punktu nadal nie ma, sprawdź adres.
      </p>}
      {!failed && <div className="map" ref={element} />}
    </section>
  )
}
