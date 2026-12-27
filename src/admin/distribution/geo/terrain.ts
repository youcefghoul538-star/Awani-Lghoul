import header from './terrain/header.json'
import binUrl from './terrain/algeria-altitude.bin?url'
import { unproject, UNITS_PER_METRE } from './projection'

/** Vertical scale: at true scale 2 000 m on a 2 000 km wide map would be invisible. */
export const EXAGGERATION = 25

export interface Terrain {
  /** Elevation in metres (bilinear interpolation of the source grid). */
  metresAt(lon: number, lat: number): number
  /** Height in scene units above the reference plane at projected position (x, y). */
  heightAt(x: number, y: number): number
}

export function createTerrain(buffer: ArrayBuffer): Terrain {
  const { width, height, step, west, north, offset } = header
  if (buffer.byteLength !== width * height * 2) throw new Error('Fichier de relief incomplet')
  const view = new DataView(buffer)
  const cell = (c: number, r: number) => view.getUint16((r * width + c) * 2, true) - offset
  const metresAt = (lon: number, lat: number) => {
    const fx = Math.max(0, Math.min(width - 1.001, (lon - west) / step))
    const fy = Math.max(0, Math.min(height - 1.001, (north - lat) / step))
    const c = Math.floor(fx), r = Math.floor(fy)
    const u = fx - c, v = fy - r
    return (cell(c, r) * (1 - u) + cell(c + 1, r) * u) * (1 - v) + (cell(c, r + 1) * (1 - u) + cell(c + 1, r + 1) * u) * v
  }
  return {
    metresAt,
    heightAt: (x, y) => metresAt(...unproject(x, y)) * UNITS_PER_METRE * EXAGGERATION,
  }
}

export const FLAT: Terrain = { metresAt: () => 0, heightAt: () => 0 }

let pending: Promise<Terrain> | null = null

/** Downloaded once per session (hashed file name, so the browser can cache it for good). */
export function loadTerrain(): Promise<Terrain> {
  pending ??= fetch(binUrl)
    .then((r) => {
      if (!r.ok) throw new Error(`Relief indisponible (${r.status})`)
      return r.arrayBuffer()
    })
    .then(createTerrain)
    .catch((e) => {
      pending = null // allow another attempt on the next visit
      throw e
    })
  return pending
}
