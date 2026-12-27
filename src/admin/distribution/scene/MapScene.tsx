import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ReactNode, type Ref } from 'react'
import { Fog, Group, MathUtils, Vector3 } from 'three'
import type { Division, Region } from '../geo/geometry'
import { FLAT, type Terrain } from '../geo/terrain'
import type { DistributionPoint } from '../model'
import CameraRig, { type CameraApi } from './CameraRig'
import Nodes from './Nodes'
import Territory from './Territory'
import { buildSurface, type Surface } from './surface'
import { SELECTED_LIFT } from './theme'

export interface Quality {
  /** continuous animation (floating, breathing, parallax) */
  animate: boolean
  /** weaker device: lower resolution, no antialiasing, one light less */
  low: boolean
}

export type HoverTarget = { kind: 'point'; id: string } | { kind: 'region'; code: string } | null

export interface MapSceneProps {
  terrain: Terrain
  regions: Region[]
  division: Division
  points: DistributionPoint[]
  selectedRegion: string | null
  selectedId: string | null
  hovered: HoverTarget
  focus: Region | null
  quality: Quality
  visible: boolean
  apiRef: Ref<CameraApi>
  onHover: (target: HoverTarget, x?: number, y?: number) => void
  onSelectRegion: (code: string) => void
  onSelectPoint: (p: DistributionPoint) => void
}

/** A very small tilt that follows the mouse (desktop only). */
function Parallax({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const group = useRef<Group>(null)
  useFrame(({ pointer }, delta) => {
    const g = group.current
    if (!g) return
    g.rotation.y = MathUtils.damp(g.rotation.y, enabled ? pointer.x * 0.018 : 0, 3, delta)
    g.rotation.x = MathUtils.damp(g.rotation.x, enabled ? -pointer.y * 0.012 : 0, 3, delta)
  })
  return <group ref={group}>{children}</group>
}

/** Light haze towards the far side of the map, following the camera distance so it never hides anything. */
function Atmosphere() {
  const fog = useRef<Fog>(null)
  const forward = useRef(new Vector3())
  useFrame(({ camera }) => {
    if (!fog.current) return
    // distance to the spot on the ground the camera is looking at
    const dir = camera.getWorldDirection(forward.current)
    const d = dir.y < -0.05 ? camera.position.y / -dir.y : camera.position.length()
    fog.current.near = d
    fog.current.far = d * 2.6
  })
  return <fog ref={fog} attach="fog" args={['#0a1831', 10, 40]} />
}

/** Development builds only: lets automated tests find the screen position of a wilaya or marker. */
function TestProbe({ regions, points, selected, land }: { regions: Region[]; points: DistributionPoint[]; selected: string | null; land: Surface }) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    let alive = true
    void Promise.all([import('../geo/projection'), import('three')]).then(([{ project }, { Raycaster }]) => {
      if (!alive) return
      const screen = (x: number, y: number, z: number) => {
        const { camera, size, gl } = get()
        const v = new Vector3(x, z, -y).project(camera)
        const r = gl.domElement.getBoundingClientRect()
        return { x: r.left + ((v.x + 1) / 2) * size.width, y: r.top + ((1 - v.y) / 2) * size.height }
      }
      Object.assign(window, {
        __dm: {
          region: (code: string) => {
            const r = regions.find((q) => q.code === code)
            return r ? screen(r.anchor[0], r.anchor[1], land.heightAt(r.anchor, r.members[0]) + (r.code === selected ? SELECTED_LIFT : 0)) : null
          },
          point: (id: string) => {
            const p = points.find((q) => q.id === id)
            if (!p) return null
            const [x, y] = project(p.longitude, p.latitude)
            const k = Math.max(0.12, Math.min(1.25, get().camera.position.distanceTo(new Vector3(x, 0, -y)) / 13))
            const lift = regions.find((r) => r.code === selected)?.members.includes(p.wilayaCode) ? SELECTED_LIFT : 0
            return screen(x, y, land.heightAt([x, y], p.wilayaCode) + lift + k * 0.26)
          },
          camera: () => get().camera.position.toArray(),
          /** Vertical gap between the rendered mesh under a marker and the height used to place it. */
          groundError: (id: string) => {
            const p = points.find((q) => q.id === id)
            if (!p) return null
            const [x, y] = project(p.longitude, p.latitude)
            const meshes: import('three').Object3D[] = []
            get().scene.updateMatrixWorld()
            get().scene.traverse((o) => o.type === 'Mesh' && !('isInstancedMesh' in o) && meshes.push(o))
            // parallax is off under reduced motion, so world and map coordinates coincide
            const hit = new Raycaster(new Vector3(x, 10, -y), new Vector3(0, -1, 0)).intersectObjects(meshes, false)[0]
            return hit ? hit.point.y - hit.object.position.z - land.heightAt([x, y], p.wilayaCode) : null
          },
          info: () => ({ ...get().gl.info.memory, calls: get().gl.info.render.calls }),
        },
      })
    })
    return () => {
      alive = false
    }
  }, [regions, points, selected, land, get])
  return null
}

export default function MapScene(p: MapSceneProps) {
  const { quality } = p
  const hoverAt = (target: HoverTarget, e?: ThreeEvent<PointerEvent>) => p.onHover(target, e?.nativeEvent.offsetX, e?.nativeEvent.offsetY)
  // no need to cut the mesh finely while the elevation file is still on its way
  const detail = p.terrain === FLAT ? 100 : quality.low ? 0.06 : 0.036
  const land = useMemo(() => buildSurface(p.regions, p.terrain, detail), [p.regions, p.terrain, detail])
  useEffect(() => () => land.dispose(), [land])
  const withPoints = new Set(p.points.map((q) => p.regions.find((r) => r.members.includes(q.wilayaCode))?.code ?? ''))
  return (
    <Canvas
      className="dm-canvas"
      dpr={quality.low ? 1 : [1, 2]}
      frameloop={!p.visible ? 'never' : quality.animate ? 'always' : 'demand'}
      gl={{ antialias: !quality.low, alpha: true, powerPreference: quality.low ? 'low-power' : 'high-performance' }}
      camera={{ fov: 38, near: 0.1, far: 200 }}
      resize={{ offsetSize: true }}
      onPointerMissed={() => p.onHover(null)}
    >
      <CameraRig focus={p.focus?.box ?? null} animate={quality.animate} apiRef={p.apiRef} />
      <Atmosphere />
      <hemisphereLight args={['#bcd8ff', '#050a16', 1.25]} />
      {/* low sun from the north-west so that slopes facing away fall into shade */}
      <directionalLight position={[-7, 5, -5]} intensity={1.7} color="#e8f2ff" />
      {!quality.low && <directionalLight position={[7, 3, 4]} intensity={0.6} color="#3f7fe0" />}
      <Parallax enabled={quality.animate && !quality.low}>
        <group rotation-x={-Math.PI / 2}>
          <Territory
            terrain={p.terrain}
            detail={detail}
            land={land}
            regions={p.regions}
            hovered={p.hovered?.kind === 'region' ? p.hovered.code : null}
            selected={p.selectedRegion}
            withPoints={withPoints}
            onHover={(code, e) => hoverAt(code ? { kind: 'region', code } : null, e)}
            onSelect={p.onSelectRegion}
          />
          <Nodes
            land={land}
            points={p.points}
            division={p.division}
            selectedRegion={p.selectedRegion}
            hoveredId={p.hovered?.kind === 'point' ? p.hovered.id : null}
            selectedId={p.selectedId}
            animate={quality.animate}
            onHover={(q, e) => hoverAt(q ? { kind: 'point', id: q.id } : null, e)}
            onSelect={p.onSelectPoint}
          />
        </group>
      </Parallax>
      {import.meta.env.DEV && <TestProbe regions={p.regions} points={p.points} selected={p.selectedRegion} land={land} />}
    </Canvas>
  )
}
