import Constrainautor from '@kninnug/constrainautor'
import Delaunator from 'delaunator'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Region, XY } from '../geo/geometry'
import type { Terrain } from '../geo/terrain'
import { LAND_DEPTH } from './theme'

/*
 * Terrain meshes. Each region is a constrained Delaunay triangulation of its border (cut so that no segment is
 * longer than `detail`) plus an even lattice of interior points. A border segment is cut at midpoints, a rule
 * that depends on the segment alone: two neighbouring wilayas, which share their border vertices, get exactly the
 * same points (no cracks), and border lines cut the same way lie exactly on the surface.
 */

const long = (a: XY, b: XY, detail: number) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 > detail * detail
const mid = (a: XY, b: XY): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

export const surfaceZ = (terrain: Terrain, p: XY) => LAND_DEPTH + terrain.heightAt(p[0], p[1])

/** Points of the segment a→b after cutting (a excluded, b included). */
function cutSegment(a: XY, b: XY, detail: number, out: XY[]) {
  if (!long(a, b, detail)) {
    out.push(b)
    return
  }
  const m = mid(a, b)
  cutSegment(a, m, detail, out)
  cutSegment(m, b, detail, out)
}

/** Triangles (counter-clockwise) covering one polygon [outer ring, ...holes]. */
function triangulate(polygon: XY[][], detail: number): [XY, XY, XY][] {
  const points: XY[] = []
  const ids = new Map<string, number>()
  const edges: [number, number][] = []
  const id = (p: XY) => {
    const key = `${p[0]},${p[1]}`
    let i = ids.get(key)
    if (i === undefined) ids.set(key, (i = points.push(p) - 1))
    return i
  }
  const boundary: [XY, XY][] = []
  for (const ring of polygon)
    for (let i = 0; i < ring.length - 1; i++) {
      const cut: XY[] = [ring[i]]
      cutSegment(ring[i], ring[i + 1], detail, cut)
      for (let k = 0; k < cut.length - 1; k++) {
        const a = id(cut[k]), b = id(cut[k + 1])
        if (a === b) continue
        edges.push([a, b])
        boundary.push([cut[k], cut[k + 1]])
      }
    }

  // interior lattice (equilateral), skipping points that would crowd the border
  const near = new Map<string, XY[]>()
  const cell = (x: number, y: number) => `${Math.floor(x / detail)},${Math.floor(y / detail)}`
  for (const p of points) {
    const key = cell(p[0], p[1])
    const list = near.get(key)
    if (list) list.push(p)
    else near.set(key, [p])
  }
  const clearance = detail * 0.45
  const crowded = (x: number, y: number) => {
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        if (near.get(cell(x + dx * detail, y + dy * detail))?.some((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 < clearance * clearance)) return true
    return false
  }
  const rowHeight = (detail * Math.sqrt(3)) / 2
  const ys = polygon[0].map((p) => p[1])
  const minY = ys.reduce((m, v) => Math.min(m, v), Infinity)
  const maxY = ys.reduce((m, v) => Math.max(m, v), -Infinity)
  for (let row = Math.ceil(minY / rowHeight); row * rowHeight < maxY; row++) {
    const y = row * rowHeight
    // where this row crosses the border: inside between the 1st and 2nd crossing, the 3rd and 4th…
    const xs: number[] = []
    for (const [a, b] of boundary) if (a[1] > y !== b[1] > y) xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]))
    xs.sort((p, q) => p - q)
    const shift = row % 2 ? detail / 2 : 0
    for (let i = 0; i + 1 < xs.length; i += 2)
      for (let x = Math.ceil((xs[i] - shift) / detail) * detail + shift; x < xs[i + 1]; x += detail) if (!crowded(x, y)) id([x, y])
  }

  const delaunay = Delaunator.from(points)
  new Constrainautor(delaunay).constrainAll(edges)

  // keep the triangles whose centre is inside the polygon (segments are bucketed by row to stay fast)
  const rows = new Map<number, [XY, XY][]>()
  for (const seg of boundary) {
    const from = Math.floor(Math.min(seg[0][1], seg[1][1]) / detail)
    const to = Math.floor(Math.max(seg[0][1], seg[1][1]) / detail)
    for (let r = from; r <= to; r++) {
      const list = rows.get(r)
      if (list) list.push(seg)
      else rows.set(r, [seg])
    }
  }
  const inside = (x: number, y: number) => {
    let c = false
    for (const [a, b] of rows.get(Math.floor(y / detail)) ?? [])
      if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) c = !c
    return c
  }

  const faces: [XY, XY, XY][] = []
  const t = delaunay.triangles
  for (let i = 0; i < t.length; i += 3) {
    const a = points[t[i]], b = points[t[i + 1]], c = points[t[i + 2]]
    if (!inside((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)) continue
    const ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0
    faces.push(ccw ? [a, b, c] : [a, c, b])
  }
  return faces
}

const smooth = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** Normal and colour multiplier of a surface point, both derived from the elevation data alone. */
function shade(terrain: Terrain, p: XY) {
  const h = 0.042 // one source cell
  const dx = (terrain.heightAt(p[0] + h, p[1]) - terrain.heightAt(p[0] - h, p[1])) / (2 * h)
  const dy = (terrain.heightAt(p[0], p[1] + h) - terrain.heightAt(p[0], p[1] - h)) / (2 * h)
  const len = Math.hypot(dx, dy, 1)
  const normal = [-dx / len, -dy / len, 1 / len]
  // cartographic hillshade, light from the north-west
  const lit = (normal[0] * -0.5 + normal[1] * 0.5 + normal[2] * 0.707) / 0.707
  const hill = Math.max(0.55, Math.min(1.9, 1 + (lit - 1) * 1.35))
  // hypsometric tint: same navy hue, lighter and greyer with altitude (highlands, ranges, summits)
  const z = terrain.heightAt(p[0], p[1])
  const up = smooth(0.03, 0.18, z)
  const peak = smooth(0.18, 0.42, z)
  const tint = (0.8 + up * 1.15 + peak * 1.1) * hill
  return { normal, color: [tint * (1 + up * 0.45), tint * (1 + up * 0.18), tint] }
}

/** Top surface (group 0) and side walls down to the base (group 1) of one region. */
export function landGeometry(region: Region, terrain: Terrain, detail: number): BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const cache = new Map<string, { z: number; normal: number[]; color: number[] }>()
  const at = (p: XY) => {
    const key = `${p[0]},${p[1]}`
    let v = cache.get(key)
    if (!v) cache.set(key, (v = { z: surfaceZ(terrain, p), ...shade(terrain, p) }))
    return v
  }
  const top = (p: XY) => {
    const v = at(p)
    positions.push(p[0], p[1], v.z)
    normals.push(...v.normal)
    colors.push(...v.color)
  }

  for (const polygon of region.polygons)
    for (const [p, q, r] of triangulate(polygon, detail)) {
      top(p)
      top(q)
      top(r)
    }
  const topCount = positions.length / 3

  for (const polygon of region.polygons)
    polygon.forEach((ring, ringIndex) => {
      let area = 0
      for (let i = 0; i < ring.length - 1; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
      // walls must face away from the land: outside for the outer ring, inside for a hole
      const oriented = area > 0 === (ringIndex === 0) ? ring : [...ring].reverse()
      for (let i = 0; i < oriented.length - 1; i++) {
        const cut: XY[] = [oriented[i]]
        cutSegment(oriented[i], oriented[i + 1], detail, cut)
        for (let k = 0; k < cut.length - 1; k++) {
          const a = cut[k], b = cut[k + 1]
          const za = at(a).z, zb = at(b).z
          positions.push(a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], zb, a[0], a[1], 0, b[0], b[1], zb, a[0], a[1], za)
          const nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny) || 1
          for (let v = 0; v < 6; v++) {
            normals.push(nx / l, ny / l, 0)
            colors.push(1, 1, 1)
          }
        }
      }
    })

  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  g.addGroup(0, topCount, 0)
  g.addGroup(topCount, positions.length / 3 - topCount, 1)
  g.computeBoundingSphere()
  return g
}

/** Border segments (x1,y1,x2,y2…) draped on the terrain, `above` units over the surface. */
export function drapedLines(segments: number[], terrain: Terrain, detail: number, above: number): BufferGeometry {
  const positions: number[] = []
  for (let i = 0; i < segments.length; i += 4) {
    const a: XY = [segments[i], segments[i + 1]]
    const cut: XY[] = [a]
    cutSegment(a, [segments[i + 2], segments[i + 3]], detail, cut)
    for (let k = 0; k < cut.length - 1; k++)
      for (const p of [cut[k], cut[k + 1]]) positions.push(p[0], p[1], surfaceZ(terrain, p) + above)
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3))
}

export interface Surface {
  geometries: Map<string, BufferGeometry>
  /** Height of the rendered mesh at a position, so that markers stand exactly on what is drawn. */
  heightAt(p: XY, wilayaCode: string): number
  dispose(): void
}

export function buildSurface(regions: Region[], terrain: Terrain, detail: number): Surface {
  const geometries = new Map(regions.map((r) => [r.code, landGeometry(r, terrain, detail)]))
  return {
    geometries,
    heightAt([x, y], wilayaCode) {
      const region = regions.find((r) => r.members.includes(wilayaCode))
      const g = region && geometries.get(region.code)
      if (g) {
        const a = g.getAttribute('position').array
        for (let i = 0; i < g.groups[0].count * 3; i += 9) {
          const ax = a[i], ay = a[i + 1], bx = a[i + 3] - ax, by = a[i + 4] - ay, cx = a[i + 6] - ax, cy = a[i + 7] - ay
          const det = bx * cy - by * cx
          if (!det) continue
          const u = ((x - ax) * cy - (y - ay) * cx) / det
          const v = (bx * (y - ay) - by * (x - ax)) / det
          if (u >= -1e-5 && v >= -1e-5 && u + v <= 1 + 1e-5) return a[i + 2] + u * (a[i + 5] - a[i + 2]) + v * (a[i + 8] - a[i + 2])
        }
      }
      return surfaceZ(terrain, [x, y]) // e.g. a harbour just outside the simplified shoreline
    },
    dispose: () => geometries.forEach((g) => g.dispose()),
  }
}
