import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { MathUtils, MOUSE, PerspectiveCamera, TOUCH, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { countryBox, type Box } from '../geo/geometry'

export interface CameraApi {
  reset(): void
  zoom(factor: number): void
  rotate(radians: number): void
  pan(dx: number, dy: number): void
}

const DEFAULT_POLAR = 0.62 // tilt from straight above
const MIN_DISTANCE = 1.4

/** The map lies flat: scene x = east, scene z = -north. */
const centre = (b: Box) => new Vector3((b.minX + b.maxX) / 2, 0, -(b.minY + b.maxY) / 2)

function fitDistance(box: Box, camera: PerspectiveCamera): number {
  const t = Math.tan(MathUtils.degToRad(camera.fov) / 2)
  const byHeight = ((box.maxY - box.minY) * Math.cos(DEFAULT_POLAR * 0.6)) / (2 * t)
  const byWidth = (box.maxX - box.minX) / (2 * t * camera.aspect)
  return Math.max(byHeight, byWidth) * 1.18
}

export default function CameraRig({ focus, animate, apiRef }: { focus: Box | null; animate: boolean; apiRef: Ref<CameraApi> }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const element = useThree((s) => s.gl.domElement)
  const invalidate = useThree((s) => s.invalidate)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  const controls = useRef<OrbitControls | null>(null)
  const goal = useRef<{ target: Vector3; position: Vector3 } | null>(null)
  const placed = useRef(false)

  useEffect(() => {
    const c = new OrbitControls(camera, element)
    c.enableDamping = true
    c.dampingFactor = 0.09
    c.screenSpacePanning = false
    c.zoomSpeed = 0.8
    c.rotateSpeed = 0.55
    c.minPolarAngle = 0.08
    c.maxPolarAngle = 1.05
    c.minAzimuthAngle = -0.7
    c.maxAzimuthAngle = 0.7
    c.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE }
    c.touches = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE }
    const stop = () => (goal.current = null)
    const change = () => invalidate()
    c.addEventListener('start', stop)
    c.addEventListener('change', change)
    controls.current = c
    return () => {
      c.removeEventListener('start', stop)
      c.removeEventListener('change', change)
      c.dispose()
      controls.current = null
    }
  }, [camera, element, invalidate])

  const frame = (box: Box | null) => {
    const c = controls.current
    if (!c) return
    const b = box ?? countryBox
    const target = centre(b)
    const distance = Math.max(MIN_DISTANCE * 1.3, fitDistance(b, camera) * (box ? 1.25 : 1))
    const position = target.clone().add(new Vector3(0, Math.cos(DEFAULT_POLAR), Math.sin(DEFAULT_POLAR)).multiplyScalar(distance))
    const whole = fitDistance(countryBox, camera)
    c.minDistance = MIN_DISTANCE
    c.maxDistance = whole * 1.5
    if (!animate || !placed.current) {
      placed.current = true
      camera.position.copy(position)
      c.target.copy(target)
      c.update()
      goal.current = null
    } else goal.current = { target, position }
    invalidate()
  }

  useEffect(() => frame(focus), [focus, aspect]) // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(apiRef, () => ({
    reset: () => frame(null),
    zoom: (factor) => {
      const c = controls.current
      if (!c) return
      goal.current = null
      const offset = camera.position.clone().sub(c.target)
      offset.setLength(MathUtils.clamp(offset.length() * factor, c.minDistance, c.maxDistance))
      camera.position.copy(c.target).add(offset)
      c.update()
    },
    rotate: (radians) => {
      const c = controls.current
      if (!c) return
      goal.current = null
      const offset = camera.position.clone().sub(c.target)
      const azimuth = Math.atan2(offset.x, offset.z)
      const next = MathUtils.clamp(azimuth + radians, c.minAzimuthAngle, c.maxAzimuthAngle)
      offset.applyAxisAngle(new Vector3(0, 1, 0), next - azimuth)
      camera.position.copy(c.target).add(offset)
      c.update()
    },
    pan: (dx, dy) => {
      const c = controls.current
      if (!c) return
      goal.current = null
      const step = camera.position.distanceTo(c.target) * 0.08
      const move = new Vector3(dx * step, 0, dy * step)
      camera.position.add(move)
      c.target.add(move)
      c.update()
    },
  }))

  useFrame((_, delta) => {
    const c = controls.current
    if (!c) return
    if (goal.current) {
      const k = 1 - Math.exp(-Math.min(delta, 0.1) * 5)
      c.target.lerp(goal.current.target, k)
      camera.position.lerp(goal.current.position, k)
      if (camera.position.distanceTo(goal.current.position) < 0.005) goal.current = null
      invalidate()
    }
    // never let the map be dragged out of sight
    const x = MathUtils.clamp(c.target.x, countryBox.minX, countryBox.maxX)
    const z = MathUtils.clamp(c.target.z, -countryBox.maxY, -countryBox.minY)
    if (x !== c.target.x || z !== c.target.z) {
      camera.position.x += x - c.target.x
      camera.position.z += z - c.target.z
      c.target.set(x, 0, z)
    }
    c.update()
  })
  return null
}
