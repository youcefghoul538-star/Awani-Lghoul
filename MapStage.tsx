import { Component, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { WILAYAS } from '../../data/wilayas'
import { regionCode } from './geo/geometry'
import { EXAGGERATION, FLAT, loadTerrain, type Terrain } from './geo/terrain'
import { STATUS_LABEL } from './labels'
import type { DistributionPoint, PointStatus } from './model'
import type { CameraApi } from './scene/CameraRig'
import MapScene, { type HoverTarget, type MapSceneProps, type Quality } from './scene/MapScene'
import { STATUS_COLOR } from './scene/theme'

export const wilayaName = (code: string) => WILAYAS.find((w) => w.code === code)

function media(query: string) {
  return typeof window !== 'undefined' && !!window.matchMedia?.(query).matches
}

function useQuality(): Quality {
  const [reduced, setReduced] = useState(() => media('(prefers-reduced-motion: reduce)'))
  useEffect(() => {
    const m = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!m) return
    const on = () => setReduced(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  const low = useMemo(
    () => media('(max-width: 700px)') || (media('(pointer: coarse)') && (navigator.hardwareConcurrency ?? 4) <= 4) || (navigator.hardwareConcurrency ?? 8) <= 2,
    [],
  )
  return { low, animate: !reduced }
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="dm-fallback" role="alert">
        <strong>La carte 3D ne peut pas s’afficher sur cet appareil.</strong>
        <span>Le navigateur n’a pas accès à l’accélération graphique (WebGL). Les filtres et les listes restent utilisables.</span>
      </div>
    )
  }
}

/** The map draws flat at once and gains its relief as soon as the elevation file has arrived. */
function useTerrain() {
  const [state, setState] = useState<{ terrain: Terrain; failed: boolean }>({ terrain: FLAT, failed: false })
  useEffect(() => {
    let alive = true
    loadTerrain().then(
      (terrain) => alive && setState({ terrain, failed: false }),
      () => alive && setState({ terrain: FLAT, failed: true }),
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}

type StageProps = Omit<MapSceneProps, 'quality' | 'visible' | 'apiRef' | 'onHover' | 'hovered' | 'terrain'> & {
  onBack: () => void
}

/** Frame around the WebGL scene: tooltip, legend, camera buttons, keyboard and fullscreen. */
export default function MapStage({ onBack, ...scene }: StageProps) {
  const quality = useQuality()
  const { terrain, failed } = useTerrain()
  const root = useRef<HTMLDivElement>(null)
  const api = useRef<CameraApi>(null)
  const tip = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<HoverTarget>(null)
  const [visible, setVisible] = useState(true)
  const [full, setFull] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : ''
    return () => {
      document.body.style.cursor = ''
    }
  }, [hovered])

  const onHover = useCallback((target: HoverTarget, x?: number, y?: number) => {
    setHovered((cur) => {
      const same = JSON.stringify(cur) === JSON.stringify(target)
      return same ? cur : target
    })
    // move the tooltip without re-rendering on every mouse move
    const el = tip.current
    if (el && x != null && y != null) {
      const host = root.current!
      el.style.left = `${Math.min(x + 14, host.clientWidth - 230)}px`
      el.style.top = `${Math.min(y + 14, host.clientHeight - 100)}px`
    }
  }, [])

  const toggleFull = () => {
    if (full) {
      if (document.fullscreenElement) void document.exitFullscreen()
      setFull(false)
    } else if (root.current?.requestFullscreen) void root.current.requestFullscreen().catch(() => setFull(true))
    else setFull(true) // iOS Safari: CSS fallback
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return
    const a = api.current
    const actions: Record<string, () => void> = {
      ArrowLeft: () => a?.pan(-1, 0),
      ArrowRight: () => a?.pan(1, 0),
      ArrowUp: () => a?.pan(0, -1),
      ArrowDown: () => a?.pan(0, 1),
      '+': () => a?.zoom(0.8),
      '=': () => a?.zoom(0.8),
      '-': () => a?.zoom(1.25),
      q: () => a?.rotate(-0.15),
      e: () => a?.rotate(0.15),
      '0': () => {
        onBack()
        a?.reset()
      },
      Escape: () => {
        if (full) toggleFull()
        else onBack()
      },
    }
    const run = actions[e.key]
    if (run) {
      e.preventDefault()
      run()
    }
  }

  const point: DistributionPoint | undefined = hovered?.kind === 'point' ? scene.points.find((p) => p.id === hovered.id) : undefined
  const region = hovered?.kind === 'region' ? wilayaName(hovered.code) : undefined
  const count = hovered?.kind === 'region' ? scene.points.filter((p) => regionCode(p.wilayaCode, scene.division) === hovered.code).length : 0
  const selected = scene.selectedRegion ? wilayaName(scene.selectedRegion) : null

  return (
    <div
      ref={root}
      className={full ? 'dm-stage dm-stage--full' : 'dm-stage'}
      tabIndex={0}
      role="application"
      aria-label="Carte 3D de l’Algérie. Flèches : déplacer. Plus et moins : zoom. Q et E : rotation. 0 : vue complète. Échap : retour."
      onKeyDown={onKey}
      onPointerLeave={() => setHovered(null)}
    >
      <SceneBoundary>
        <MapScene {...scene} terrain={terrain} hovered={hovered} quality={quality} visible={visible} apiRef={api} onHover={onHover} />
      </SceneBoundary>

      <div ref={tip} className="dm-tip" role="status" hidden={!point && !region}>
        {point ? (
          <>
            <strong>{point.name}</strong>
            <span>{wilayaName(point.wilayaCode)?.fr ?? '—'}</span>
            <span><i style={{ background: STATUS_COLOR[point.status] }} />{STATUS_LABEL[point.status]}</span>
          </>
        ) : region ? (
          <>
            <strong>{region.code} · {region.fr} <bdi>{region.ar}</bdi></strong>
            <span>{count ? `${count} point${count > 1 ? 's' : ''} de distribution` : 'Aucun point affiché'}</span>
          </>
        ) : null}
      </div>

      {selected && (
        <div className="dm-crumb">
          <button type="button" onClick={onBack}>← Toute l’Algérie</button>
          <strong>{selected.code} · {selected.fr}</strong>
        </div>
      )}

      <div className="dm-controls" role="group" aria-label="Contrôles de la caméra">
        <button type="button" onClick={() => api.current?.zoom(0.75)} aria-label="Zoomer" title="Zoomer">+</button>
        <button type="button" onClick={() => api.current?.zoom(1.33)} aria-label="Dézoomer" title="Dézoomer">−</button>
        <button type="button" onClick={() => api.current?.rotate(-0.2)} aria-label="Pivoter à gauche" title="Pivoter à gauche">⟲</button>
        <button type="button" onClick={() => api.current?.rotate(0.2)} aria-label="Pivoter à droite" title="Pivoter à droite">⟳</button>
        <button type="button" onClick={() => { onBack(); api.current?.reset() }} aria-label="Réinitialiser la vue" title="Réinitialiser la vue">⌂</button>
        <button type="button" onClick={toggleFull} aria-pressed={full} aria-label="Plein écran" title="Plein écran">⛶</button>
      </div>

      <ul className="dm-legend" aria-label="Légende">
        {(Object.keys(STATUS_LABEL) as PointStatus[]).map((s) => (
          <li key={s}><i style={{ background: STATUS_COLOR[s] }} />{STATUS_LABEL[s]}</li>
        ))}
      </ul>

      {failed && <p className="dm-relief-error" role="alert">Relief indisponible : carte affichée à plat.</p>}
      <p className="dm-attrib" data-relief={terrain === FLAT ? 'flat' : 'ready'}>Limites : © contributeurs <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> (ODbL) · Relief ×{EXAGGERATION} : Mapzen Terrain Tiles (USGS, NOAA)</p>
    </div>
  )
}
