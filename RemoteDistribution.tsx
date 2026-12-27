import { useCallback, useMemo, useState } from 'react'
import { useToast } from '../../components/Toast'
import { formatDate } from '../../lib/format'
import { requireSupabase } from '../../lib/supabase'
import { useCoords } from '../distribution/coordsStore'
import { demoPoints } from '../distribution/demoData'
import { regionCode, regions, type Division } from '../distribution/geo/geometry'
import { STATUS_LABEL, TYPE_OPTIONS } from '../distribution/labels'
import MapStage, { wilayaName } from '../distribution/MapStage'
import { buildContacts, computeKpis, filterPoints, type Coords, type DistributionPoint, type Filters } from '../distribution/model'
import SidePanel from '../distribution/SidePanel'
import { fetchAdminQuotes, fetchTraders } from '../remote/repo'
import { useRemote } from '../remote/useRemote'
import { PageHead, Pill } from '../ui'
import '../../styles/distribution.css'

const NO_FILTERS: Filters = { wilaya: '', status: '', type: '' }

async function loadData() {
  const client = requireSupabase()
  // quotes only enrich the sheet (address, business type): the map still works without them
  const [traders, quotes] = await Promise.all([fetchTraders(client), fetchAdminQuotes(client).catch(() => [])])
  return { traders, quotes, at: new Date().toISOString() }
}

/** Distribution Intelligence: wholesale contacts on a 3D map of Algeria. Read-only towards Supabase. */
export default function RemoteDistribution() {
  const toast = useToast()
  const remote = useRemote(loadData)
  const { coords, save } = useCoords()
  const [demo, setDemo] = useState(false)
  const [division, setDivision] = useState<Division>(69)
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [region, setRegion] = useState<string | null>(null)
  const [pointId, setPointId] = useState<string | null>(null)

  const shapes = useMemo(() => regions(division), [division])
  const contacts = useMemo(() => buildContacts(remote.data?.traders ?? [], remote.data?.quotes ?? [], coords), [remote.data, coords])
  const fake = useMemo(() => demoPoints(), [])
  const all = useMemo(() => (demo ? fake : contacts.flatMap((c) => (c.point ? [c.point] : []))), [demo, fake, contacts])
  const visible = useMemo(() => filterPoints(all, filters, division), [all, filters, division])
  const selected = visible.find((p) => p.id === pointId) ?? null

  const kpis = useMemo(() => {
    const records = demo
      ? fake
      : contacts.map((c) => ({ status: c.trader.status, wilayaCode: c.point?.wilayaCode ?? c.declaredWilayaCode, createdAt: c.trader.createdAt }))
    return computeKpis(records, all, division)
  }, [demo, fake, contacts, all, division])
  const known = demo || !!remote.data
  const show = (n: number) => (known ? n : '—')

  const selectRegion = useCallback((code: string | null) => {
    setRegion(code)
    setPointId(null)
    // a wilaya filter on another wilaya would leave the focused one empty
    setFilters((f) => (f.wilaya && f.wilaya !== code ? { ...f, wilaya: '' } : f))
  }, [])
  const selectPoint = useCallback((p: DistributionPoint | null) => setPointId(p?.id ?? null), [])
  const saveCoords = (id: string, value: Coords | null) => {
    const stored = save(id, value)
    toast.show(stored ? (value ? 'Position enregistrée sur cet appareil' : 'Position retirée') : 'Stockage du navigateur indisponible : position gardée pour cette visite seulement.')
  }
  const changeDivision = (d: Division) => {
    setDivision(d)
    setRegion((r) => (r ? regionCode(r, d) : r))
    setFilters((f) => (f.wilaya ? { ...f, wilaya: regionCode(f.wilaya, d) } : f))
  }
  const toggleDemo = () => {
    setDemo((v) => !v)
    setPointId(null)
    setFilters(NO_FILTERS)
  }

  const focus = shapes.find((r) => r.code === (region ?? filters.wilaya)) ?? null
  const status = demo ? <Pill tone="warn">Mode démonstration</Pill> : remote.error ? <Pill tone="bad">Données indisponibles</Pill> : remote.loading && !remote.data ? <Pill tone="info">Chargement des contacts…</Pill> : <Pill tone="ok">Carte à jour</Pill>
  const filtered = filters.wilaya || filters.status || filters.type

  // shown above the map, never on top of it, so no wilaya is ever covered
  const notice =
    !demo && known && all.length === 0 ? (
      <div className="dm-note" role="status">
        <span>
          <strong>Aucun point placé sur la carte.</strong>{' '}
          {contacts.length ? 'Ajoutez la position de vos commerçants depuis la liste « Sans position ».' : 'Aucun commerçant enregistré pour le moment.'}
        </span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={toggleDemo}>Voir la démonstration</button>
      </div>
    ) : filtered && all.length > 0 && visible.length === 0 ? (
      <div className="dm-note" role="status"><strong>Aucun point ne correspond aux filtres.</strong></div>
    ) : null

  return (
    <>
      <PageHead
        title="Distribution Intelligence"
        subtitle="Vos points de distribution sur la carte d’Algérie, par wilaya."
        actions={
          <>
            {status}
            {!demo && remote.data && <small className="muted">Actualisé : {formatDate(remote.data.at, 'fr')}</small>}
            <button type="button" className="btn btn--ghost btn--sm" aria-pressed={demo} onClick={toggleDemo}>
              {demo ? 'Quitter la démonstration' : 'Voir la démonstration'}
            </button>
          </>
        }
      />
      {remote.error && !demo && (
        <div className="alert alert--bad" role="alert">
          {remote.error} <button type="button" className="linkbtn" onClick={() => void remote.reload()}>Réessayer</button>
        </div>
      )}
      {demo && <div className="alert alert--warn" role="status"><strong>Données fictives.</strong> Ces points et ces chiffres servent uniquement à essayer la carte ; rien n’est enregistré.</div>}

      <div className="kpis">
        <div className="kpi"><span>Distributeurs{demo && ' (démo)'}</span><strong>{show(kpis.distributors)}</strong><small>{known ? `clients actifs sur ${kpis.contacts} contacts` : 'clients actifs'}</small></div>
        <div className="kpi"><span>Wilayas couvertes{demo && ' (démo)'}</span><strong>{show(kpis.coveredWilayas)}</strong><small>sur {division}, avec un client actif</small></div>
        <div className="kpi"><span>Points actifs{demo && ' (démo)'}</span><strong>{show(kpis.activePoints)}</strong><small>clients actifs placés sur la carte</small></div>
        <div className="kpi"><span>Nouveaux{demo && ' (démo)'}</span><strong>{show(kpis.newLocations)}</strong><small>ajoutés depuis 30 jours</small></div>
      </div>

      <div className="a-toolbar dm-filters">
        <select aria-label="Wilaya" value={filters.wilaya} onChange={(e) => { setFilters({ ...filters, wilaya: e.target.value }); setRegion(e.target.value || null); setPointId(null) }}>
          <option value="">Toutes les wilayas</option>
          {shapes.map((r) => <option key={r.code} value={r.code}>{r.code} - {wilayaName(r.code)?.fr}</option>)}
        </select>
        <select aria-label="Statut client" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as Filters['status'] })}>
          <option value="">Tous les statuts</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Type de point" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
          <option value="">Tous les types</option>
          {Object.entries(TYPE_OPTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="seg" role="group" aria-label="Découpage administratif">
          <button type="button" aria-pressed={division === 69} onClick={() => changeDivision(69)}>69 wilayas</button>
          <button type="button" aria-pressed={division === 58} onClick={() => changeDivision(58)}>58 wilayas</button>
        </div>
        {(filtered || region) && <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setFilters(NO_FILTERS); selectRegion(null) }}>Effacer</button>}
      </div>

      {notice}

      <div className="dm-layout">
        <MapStage
          regions={shapes}
          division={division}
          points={visible}
          selectedRegion={region}
          selectedId={selected?.id ?? null}
          focus={focus}
          onSelectRegion={selectRegion}
          onSelectPoint={selectPoint}
          onBack={() => { setFilters((f) => ({ ...f, wilaya: '' })); selectRegion(null) }}
        />
        <SidePanel
          division={division}
          demo={demo}
          points={visible}
          contacts={contacts}
          selectedPoint={selected}
          selectedRegion={region}
          onSelectPoint={selectPoint}
          onSelectRegion={(c) => { setFilters((f) => ({ ...f, wilaya: '' })); selectRegion(c) }}
          onSaveCoords={saveCoords}
        />
      </div>
    </>
  )
}
