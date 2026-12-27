import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Object3D,
  ShaderMaterial,
  Sphere,
  Vector3,
} from 'three'
import { regionCode, type Division } from '../geo/geometry'
import { project } from '../geo/projection'
import type { DistributionPoint } from '../model'
import type { Surface } from './surface'
import { SELECTED_LIFT, STATUS_COLOR } from './theme'

const glowShader = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uPixelRatio: { value: 1 } },
    vertexShader: `
      attribute vec3 color; attribute float size; attribute float alpha;
      uniform float uPixelRatio;
      varying vec3 vColor; varying float vAlpha;
      void main() {
        vColor = color; vAlpha = alpha;
        gl_PointSize = size * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = pow(max(0.0, 1.0 - d), 2.2) * vAlpha;
        gl_FragColor = vec4(vColor, a);
        #include <colorspace_fragment>
      }`,
  })

interface Props {
  land: Surface
  points: DistributionPoint[]
  division: Division
  selectedRegion: string | null
  hoveredId: string | null
  selectedId: string | null
  animate: boolean
  onHover: (point: DistributionPoint | null, e?: ThreeEvent<PointerEvent>) => void
  onSelect: (point: DistributionPoint) => void
}

/**
 * Markers use instanced geometry for a crisp beacon core and ground halo, plus an invisible
 * touch target, a restrained glow point cloud, and stems tying each beacon to its ground position.
 */
export default function Nodes({ land, points, division, selectedRegion, hoveredId, selectedId, animate, onHover, onSelect }: Props) {
  const spheres = useRef<InstancedMesh>(null)
  const halos = useRef<InstancedMesh>(null)
  const hits = useRef<InstancedMesh>(null)
  const invalidate = useThree((s) => s.invalidate)
  const count = points.length
  const scales = useRef(new Float32Array(0))

  const buffers = useMemo(() => {
    const stems = new BufferGeometry()
    stems.setAttribute('position', new BufferAttribute(new Float32Array(count * 6), 3).setUsage(DynamicDrawUsage))
    const glow = new BufferGeometry()
    glow.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage))
    glow.setAttribute('color', new BufferAttribute(new Float32Array(count * 3), 3))
    glow.setAttribute('size', new BufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage))
    glow.setAttribute('alpha', new BufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage))
    return { stems, glow, material: glowShader() }
  }, [count])
  useEffect(
    () => () => {
      buffers.stems.dispose()
      buffers.glow.dispose()
      buffers.material.dispose()
    },
    [buffers],
  )

  const positions = useMemo(() => points.map((p) => project(p.longitude, p.latitude)), [points])
  // ground height under each marker, read from the mesh that is drawn
  const grounds = useMemo(() => positions.map((p, i) => land.heightAt(p, points[i].wilayaCode)), [positions, points, land])
  useEffect(() => invalidate(), [grounds, invalidate])
  const dimmed = useMemo(
    () => points.map((p) => !!selectedRegion && regionCode(p.wilayaCode, division) !== selectedRegion),
    [points, selectedRegion, division],
  )

  useEffect(() => {
    const color = new Color()
    const attr = buffers.glow.getAttribute('color') as BufferAttribute
    points.forEach((p, i) => {
      color.set(STATUS_COLOR[p.status])
      if (dimmed[i]) color.multiplyScalar(0.35)
      spheres.current?.setColorAt(i, color)
      halos.current?.setColorAt(i, color)
      attr.setXYZ(i, color.r, color.g, color.b)
    })
    attr.needsUpdate = true
    if (spheres.current?.instanceColor) spheres.current.instanceColor.needsUpdate = true
    if (halos.current?.instanceColor) halos.current.instanceColor.needsUpdate = true
    // picking uses a fixed bounding sphere big enough for the whole country, whatever the current bobbing
    for (const mesh of [spheres.current, hits.current]) if (mesh) mesh.boundingSphere = new Sphere(new Vector3(), 100)
    invalidate()
  }, [points, dimmed, buffers, invalidate])

  const dummy = useMemo(() => new Object3D(), [])

  useFrame(({ camera, clock, gl }, delta) => {
    const mesh = spheres.current
    const hit = hits.current
    if (!mesh || !hit) return
    if (scales.current.length !== count) scales.current = new Float32Array(count).fill(1)
    const t = animate ? clock.elapsedTime : 0
    const ease = animate ? Math.min(1, delta * 10) : 1
    const pos = buffers.glow.getAttribute('position') as BufferAttribute
    const stem = buffers.stems.getAttribute('position') as BufferAttribute
    const size = buffers.glow.getAttribute('size') as BufferAttribute
    const alpha = buffers.glow.getAttribute('alpha') as BufferAttribute
    buffers.material.uniforms.uPixelRatio.value = gl.getPixelRatio()
    let settling = false

    for (let i = 0; i < count; i++) {
      const p = points[i]
      const [x, y] = positions[i]
      const emphasised = p.id === hoveredId || p.id === selectedId
      const target = emphasised ? 1.65 : 1
      const s = (scales.current[i] += (target - scales.current[i]) * ease)
      if (Math.abs(target - s) > 0.01) settling = true
      // keep a near-constant size on screen: large enough from afar, not huge up close
      dummy.position.set(x, y, 0)
      const k = Math.max(0.12, Math.min(1.25, camera.position.distanceTo(mesh.localToWorld(dummy.position.clone())) / 13))
      const phase = i * 1.7
      const alive = p.status !== 'inactive' ? 1 : 0
      const ground = grounds[i] + (selectedRegion && !dimmed[i] ? SELECTED_LIFT : 0)
      const z = ground + k * (0.26 + 0.035 * Math.sin(t * 1.4 + phase) * alive)
      const breathe = 1 + 0.14 * Math.sin(t * 2 + phase) * alive

      // A crisp, larger beacon core replaces the barely-visible pinprick.
      dummy.position.set(x, y, z)
      dummy.scale.setScalar(0.085 * k * s)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)

      // Ground halo: a clean illuminated ring makes the exact location readable
      // without turning the map into a field of oversized neon blobs.
      dummy.position.set(x, y, ground + 0.018 * k)
      dummy.scale.setScalar(0.145 * k * s)
      dummy.updateMatrix()
      halos.current?.setMatrixAt(i, dummy.matrix)
      dummy.position.set(x, y, z)
      dummy.scale.setScalar(0.12 * k)
      dummy.updateMatrix()
      hit.setMatrixAt(i, dummy.matrix)

      pos.setXYZ(i, x, y, z)
      stem.setXYZ(i * 2, x, y, ground)
      stem.setXYZ(i * 2 + 1, x, y, z)
      size.setX(i, (p.status === 'inactive' ? 14 : 25) * breathe * s)
      alpha.setX(i, dimmed[i] ? 0.12 : emphasised ? 0.58 : p.status === 'inactive' ? 0.18 : 0.32)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (halos.current) halos.current.instanceMatrix.needsUpdate = true
    hit.instanceMatrix.needsUpdate = true
    pos.needsUpdate = stem.needsUpdate = size.needsUpdate = alpha.needsUpdate = true
    if (settling) invalidate()
  })

  if (!count) return null
  const at = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.instanceId == null ? undefined : points[e.instanceId])
  return (
    <group>
      <lineSegments geometry={buffers.stems} frustumCulled={false} raycast={() => null}>
        <lineBasicMaterial color="#9fd0ff" transparent opacity={0.45} />
      </lineSegments>
      <instancedMesh key={`s${count}`} ref={spheres} args={[undefined, undefined, count]} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[1, 24, 18]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh key={`r${count}`} ref={halos} args={[undefined, undefined, count]} frustumCulled={false} raycast={() => null}>
        <torusGeometry args={[1, 0.055, 8, 32]} />
        <meshBasicMaterial transparent opacity={0.82} toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        key={`h${count}`}
        ref={hits}
        args={[undefined, undefined, count]}
        frustumCulled={false}
        onPointerMove={(e) => {
          e.stopPropagation()
          const p = at(e)
          if (p) onHover(p, e)
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e) => {
          e.stopPropagation()
          const p = at(e)
          if (p && e.delta <= 6) onSelect(p)
        }}
      >
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </instancedMesh>
      <points geometry={buffers.glow} material={buffers.material} frustumCulled={false} raycast={() => null} renderOrder={2} />
    </group>
  )
}
