import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { adminUrl } from '../base'
import { Pill } from '../ui'
import { regionCode, wilayaAt, type Division } from './geo/geometry'
import { REGISTRY_URL, STATUS_LABEL, typeLabel } from './labels'
import { wilayaName } from './MapStage'
import { parseCoords, type Contact, type Coords, type DistributionPoint, type PointStatus } from './model'

const tone = (s: PointStatus) => (s === 'active' ? 'ok' : s === 'inactive' ? 'neutral' : 'info')
const label = (code: string) => {
  const w = wilayaName(code)
  return w ? `${w.code} - ${w.fr}` : '—'
}

function CoordsForm({ contact, onSave }: { contact: Contact; onSave: (c: Coords) => void }) {
  const current = contact.point
  const [text, setText] = useState(current ? `${current.latitude}, ${current.longitude}` : '')
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const c = parseCoords(text)
    if (!c) return setError('Format attendu : latitude, longitude (ex. 36.1911, 5.4137).')
    if (!wilayaAt(c.longitude, c.latitude)) return setError('Ces coordonnées sont en dehors de l’Algérie (latitude d’abord).')
    setError('')
    onSave(c)
  }
  return (
    <form className="dm-coords" onSubmit={submit}>
      <label htmlFor={`geo-${contact.trader.id}`}>Latitude, longitude</label>
      <div>
        <input id={`geo-${contact.trader.id}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="36.1911, 5.4137" inputMode="text" dir="ltr" aria-invalid={!!error} />
        <button type="submit" className="btn btn--primary btn--sm">Placer</button>
      </div>
      {error && <p className="field__msg field__msg--error" role="alert">{error}</p>}
      <p className="muted small">Copiez les coordonnées depuis votre application de cartes. Elles restent sur cet appareil.</p>
    </form>
  )
}

interface Props {
  division: Division
  demo: boolean
  points: DistributionPoint[]
  contacts: Contact[]
  selectedPoint: DistributionPoint | null
  selectedRegion: string | null
  onSelectPoint: (p: DistributionPoint | null) => void
  onSelectRegion: (code: string | null) => void
  onSaveCoords: (traderId: string, c: Coords | null) => void
}

export default function SidePanel({ division, demo, points, contacts, selectedPoint, selectedRegion, onSelectPoint, onSelectRegion, onSaveCoords }: Props) {
  const [placing, setPlacing] = useState<string | null>(null)

  if (selectedPoint) {
    const p = selectedPoint
    const contact = contacts.find((c) => c.trader.id === p.traderId)
    return (
      <aside className="card dm-panel" aria-label="Fiche client">
        <div className="dm-panel__head">
          <h2>{p.name}</h2>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onSelectPoint(null)}>Fermer</button>
        </div>
        <p className="dm-panel__tags">
          <Pill tone={tone(p.status)}>{STATUS_LABEL[p.status]}</Pill>
          {p.demo && <Pill tone="warn">Démonstration</Pill>}
        </p>
        <dl className="dl">
          <div><dt>Responsable</dt><dd>{p.ownerName || '—'}</dd></div>
          <div><dt>Téléphone</dt><dd>{p.phone ? <a href={`tel:${p.phone.replace(/\s/g, '')}`} dir="ltr">{p.phone}</a> : '—'}</dd></div>
          <div><dt>Wilaya</dt><dd>{label(p.wilayaCode)}{p.declaredWilayaCode && p.declaredWilayaCode !== p.wilayaCode && <small className="muted"><br />Fiche : {label(p.declaredWilayaCode)}</small>}</dd></div>
          <div><dt>Adresse</dt><dd>{p.address || 'Non renseignée'}</dd></div>
          <div><dt>Coordonnées</dt><dd dir="ltr">{p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}</dd></div>
          <div><dt>Classification</dt><dd>{typeLabel(p.type)}</dd></div>
        </dl>
        {p.traderId && (
          <>
            <div className="dm-panel__actions">
              <Link className="btn btn--primary btn--sm" to={`${adminUrl('commercants')}?fiche=${encodeURIComponent(p.traderId)}`}>Ouvrir la fiche commerçant</Link>
              <a className="btn btn--ghost btn--sm" href={REGISTRY_URL} target="_blank" rel="noreferrer">Registre du commerce (Sidjilcom) ↗</a>
            </div>
            <p className="muted small">Lien vers le portail du CNRC pour une recherche manuelle. Aucune donnée n’en est importée.</p>
            {contact && placing === p.traderId ? (
              <CoordsForm contact={contact} onSave={(c) => { onSaveCoords(p.traderId!, c); setPlacing(null) }} />
            ) : (
              <p className="dm-panel__links">
                <button type="button" className="linkbtn" onClick={() => setPlacing(p.traderId!)}>Modifier la position</button>
                <button type="button" className="linkbtn linkbtn--bad" onClick={() => { onSaveCoords(p.traderId!, null); onSelectPoint(null) }}>Retirer de la carte</button>
              </p>
            )}
          </>
        )}
      </aside>
    )
  }

  const inRegion = (code: string) => !selectedRegion || regionCode(code, division) === selectedRegion
  const listed = points.filter((p) => inRegion(p.wilayaCode))
  const unplaced = demo ? [] : contacts.filter((c) => !c.point && inRegion(c.declaredWilayaCode))
  const region = selectedRegion ? wilayaName(selectedRegion) : null

  return (
    <aside className="card dm-panel" aria-label={region ? `Wilaya ${region.fr}` : 'Points de distribution'}>
      <div className="dm-panel__head">
        <h2>{region ? <>{region.code} · {region.fr} <bdi className="muted">{region.ar}</bdi></> : 'Points affichés'}</h2>
        {region && <button type="button" className="btn btn--ghost btn--sm" onClick={() => onSelectRegion(null)}>Toute l’Algérie</button>}
      </div>
      {listed.length === 0 && <p className="muted">{region ? 'Aucun point de distribution affiché dans cette wilaya.' : 'Aucun point à afficher.'}</p>}
      <ul className="dm-list">
        {listed.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onSelectPoint(p)}>
              <span><strong>{p.name}</strong><small className="muted">{label(p.wilayaCode)}</small></span>
              <Pill tone={tone(p.status)}>{STATUS_LABEL[p.status]}</Pill>
            </button>
          </li>
        ))}
      </ul>
      {unplaced.length > 0 && (
        <>
          <h3>Sans position ({unplaced.length})</h3>
          <ul className="dm-list">
            {unplaced.map((c) => (
              <li key={c.trader.id}>
                <button type="button" aria-expanded={placing === c.trader.id} onClick={() => setPlacing((cur) => (cur === c.trader.id ? null : c.trader.id))}>
                  <span><strong>{c.trader.businessName}</strong><small className="muted">{c.trader.wilaya || '—'}</small></span>
                  <span className="dm-list__cta">Placer</span>
                </button>
                {placing === c.trader.id && <CoordsForm contact={c} onSave={(v) => { onSaveCoords(c.trader.id, v); setPlacing(null) }} />}
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  )
}
