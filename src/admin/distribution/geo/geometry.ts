import raw from './algeria-69-wilayas.json'
import { project } from './projection'

/** 69 = official division (Law 26-06, 2026). 58 = the 2019 division: wilayas 59–69 folded into their parents. */
export type Division = 69 | 58

type LonLat = number[]
type Feature = {
  properties: { code: string; parent_code: string }
  geometry: { type: string; coordinates: unknown }
}

export type XY = [number, number]
export interface Box {
  minX: number
  minY: number
  maxX: number
  maxY: number
}
export interface Region {
  code: string
  /** Codes of the official (69) wilayas that make up this region. */
  members: string[]
  /** Projected polygons: [outer ring, ...holes] */
  polygons: XY[][][]
  /** Outline segments (shared internal borders of a grouped region removed): x1,y1,x2,y2… */
  outline: number[]
  box: Box
  /** A point well inside the largest polygon. */
  anchor: XY
}

const features = (raw as unknown as { features: Feature[] }).features
const polygonsOf = (f: Feature) =>
  (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as LonLat[][][]

const PARENT = new Map(features.map((f) => [f.properties.code, f.properties.parent_code]))
const NEW_2026 = 59

/** Region code a wilaya belongs to in the given division. */
export function regionCode(wilayaCode: string, division: Division): string {
  if (division === 58 && Number(wilayaCode) >= NEW_2026) return PARENT.get(wilayaCode) || wilayaCode
  return wilayaCode
}

function inRing(x: number, y: number, ring: ArrayLike<number>[]): boolean {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
const inPolygon = (x: number, y: number, p: ArrayLike<number>[][]) =>
  inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h))

/** Official wilaya containing a coordinate, or null when it is outside Algeria. */
export function wilayaAt(lon: number, lat: number): string | null {
  for (const f of features) if (polygonsOf(f).some((p) => inPolygon(lon, lat, p))) return f.properties.code
  return null
}

/** Outline of a set of polygons: a segment used twice is an internal border and is dropped. */
function outlineOf(polygons: XY[][][]): number[] {
  const seen = new Map<string, [XY, XY] | null>()
  const key = (p: XY) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`
  for (const poly of polygons)
    for (const ring of poly)
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i], b = ring[i + 1]
        const ka = key(a), kb = key(b)
        const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
        seen.set(k, seen.has(k) ? null : [a, b])
      }
  const out: number[] = []
  for (const s of seen.values()) if (s) out.push(s[0][0], s[0][1], s[1][0], s[1][1])
  return out
}

function boxOf(points: XY[]): Box {
  const b: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const [x, y] of points) {
    b.minX = Math.min(b.minX, x)
    b.minY = Math.min(b.minY, y)
    b.maxX = Math.max(b.maxX, x)
    b.maxY = Math.max(b.maxY, y)
  }
  return b
}

function distanceToRing(x: number, y: number, ring: XY[]): number {
  let best = Infinity
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[i + 1]
    const dx = bx - ax, dy = by - ay
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy))
  }
  return best
}

/** Grid search for the interior point farthest from the border (enough precision for focusing/labels). */
function anchorOf(polygons: XY[][][]): XY {
  const area = (p: XY[][]) => {
    const b = boxOf(p[0])
    return (b.maxX - b.minX) * (b.maxY - b.minY)
  }
  const main = polygons.reduce((a, b) => (area(b) > area(a) ? b : a))
  const b = boxOf(main[0])
  let best: XY = main[0][0]
  let bestD = -1
  const N = 20
  for (let i = 1; i < N; i++)
    for (let j = 1; j < N; j++) {
      const x = b.minX + ((b.maxX - b.minX) * i) / N
      const y = b.minY + ((b.maxY - b.minY) * j) / N
      if (!inPolygon(x, y, main)) continue
      const d = Math.min(...main.map((r) => distanceToRing(x, y, r)))
      if (d > bestD) {
        bestD = d
        best = [x, y]
      }
    }
  return best
}

const cache = new Map<Division, Region[]>()

export function regions(division: Division): Region[] {
  const hit = cache.get(division)
  if (hit) return hit
  const groups = new Map<string, { members: string[]; polygons: XY[][][] }>()
  for (const f of features) {
    const code = regionCode(f.properties.code, division)
    const g = groups.get(code) ?? { members: [], polygons: [] }
    g.members.push(f.properties.code)
    for (const p of polygonsOf(f)) g.polygons.push(p.map((r) => r.map(([lon, lat]) => project(lon, lat))))
    groups.set(code, g)
  }
  const list = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, g]): Region => ({
      code,
      members: g.members,
      polygons: g.polygons,
      outline: outlineOf(g.polygons),
      box: boxOf(g.polygons.flatMap((p) => p[0])),
      anchor: anchorOf(g.polygons),
    }))
  cache.set(division, list)
  return list
}

export const countryBox: Box = boxOf(regions(69).flatMap((r) => [[r.box.minX, r.box.minY], [r.box.maxX, r.box.maxY]] as XY[]))
export const countryOutline: number[] = outlineOf(regions(69).flatMap((r) => r.polygons))
