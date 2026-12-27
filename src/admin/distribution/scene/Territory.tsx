import type { ThreeEvent } from '@react-three/fiber'
import { memo, useEffect, useMemo } from 'react'
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute } from 'three'
import { countryOutline, type Region } from '../geo/geometry'
import type { Terrain } from '../geo/terrain'
import { drapedLines, type Surface as LandSurface } from './surface'
import { COLORS, SELECTED_LIFT } from './theme'

function flatLines(segments: number[], z: number): BufferGeometry {
  const positions: number[] = []
  for (let i = 0; i < segments.length; i += 2) positions.push(segments[i], segments[i + 1], z)
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3))
}

function useDisposable<T extends { dispose(): void }>(make: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(make, deps)
  useEffect(() => () => value.dispose(), [value])
  return value
}

interface LandProps {
  region: Region
  geometry: BufferGeometry
  color: string
  lift: number
  onHover: (code: string | null, e?: ThreeEvent<PointerEvent>) => void
  onSelect: (code: string) => void
}

const Land = memo(function Land({ region, geometry, color, lift, onHover, onSelect }: LandProps) {
  return (
    <mesh
      geometry={geometry}
      position-z={lift}
      onPointerMove={(e) => {
        e.stopPropagation()
        onHover(region.code, e)
      }}
      onPointerOut={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation()
        if (e.delta <= 6) onSelect(region.code) // a drag is a camera move, not a selection
      }}
    >
      <meshStandardMaterial attach="material-0" color={color} vertexColors roughness={0.86} metalness={0.08} />
      <meshStandardMaterial attach="material-1" color={COLORS.side} emissive={COLORS.side} emissiveIntensity={0.55} roughness={0.9} />
    </mesh>
  )
})

type Surface = { terrain: Terrain; detail: number }

function Highlight({ region, terrain, detail, z, opacity }: Surface & { region: Region; z: number; opacity: number }) {
  const geometry = useDisposable(() => drapedLines(region.outline, terrain, detail, z), [region, terrain, detail, z])
  return (
    <lineSegments geometry={geometry} renderOrder={3} raycast={() => null}>
      <lineBasicMaterial color={COLORS.highlight} transparent opacity={opacity} />
    </lineSegments>
  )
}

interface Props extends Surface {
  land: LandSurface
  regions: Region[]
  hovered: string | null
  selected: string | null
  withPoints: Set<string>
  onHover: LandProps['onHover']
  onSelect: LandProps['onSelect']
}

export default function Territory({ land, terrain, detail, regions, hovered, selected, withPoints, onHover, onSelect }: Props) {
  const borders = useDisposable(() => drapedLines(regions.flatMap((r) => r.outline), terrain, detail, 0.003), [regions, terrain, detail])
  const coast = useDisposable(() => drapedLines(countryOutline, terrain, detail, 0.005), [terrain, detail])
  const glow = useDisposable(() => flatLines(countryOutline, -0.06), [])
  return (
    <group>
      {regions.map((r, i) => (
        <Land
          key={r.code}
          region={r}
          geometry={land.geometries.get(r.code)!}
          color={
            r.code === selected ? COLORS.selected : r.code === hovered ? COLORS.hover : withPoints.has(r.code) ? COLORS.landWithPoints : i % 2 ? COLORS.land : COLORS.landAlt
          }
          lift={r.code === selected ? SELECTED_LIFT : 0}
          onHover={onHover}
          onSelect={onSelect}
        />
      ))}
      <lineSegments geometry={borders} raycast={() => null}>
        <lineBasicMaterial color={COLORS.border} transparent opacity={0.55} />
      </lineSegments>
      <lineSegments geometry={coast} raycast={() => null}>
        <lineBasicMaterial color={COLORS.coast} />
      </lineSegments>
      <lineSegments geometry={glow} raycast={() => null}>
        <lineBasicMaterial color={COLORS.coast} transparent opacity={0.28} blending={AdditiveBlending} depthWrite={false} />
      </lineSegments>
      {regions.filter((r) => r.code === hovered && r.code !== selected).map((r) => (
        <Highlight key={r.code} region={r} terrain={terrain} detail={detail} z={0.009} opacity={0.85} />
      ))}
      {regions.filter((r) => r.code === selected).map((r) => (
        <Highlight key={r.code} region={r} terrain={terrain} detail={detail} z={SELECTED_LIFT + 0.009} opacity={1} />
      ))}
    </group>
  )
}
