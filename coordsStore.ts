import { useCallback, useState } from 'react'
import type { Coords } from './model'

/**
 * The database has no latitude/longitude columns (and this phase must not change the schema), so positions
 * entered on the map page are kept in this browser only, keyed by trader id. To move them to the database
 * later, replace this hook: nothing else knows where coordinates come from.
 */
const KEY = 'awani_trader_coords_v1'

function read(): Record<string, Coords> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (!v || typeof v !== 'object') return {}
    return Object.fromEntries(
      Object.entries(v as Record<string, Coords>).filter(([, c]) => Number.isFinite(c?.latitude) && Number.isFinite(c?.longitude)),
    )
  } catch {
    return {}
  }
}

export function useCoords() {
  const [coords, setCoords] = useState(read)
  /** Returns false when the browser refused to store the value (kept for this visit only). */
  const save = useCallback((id: string, value: Coords | null): boolean => {
    const next = read()
    if (value) next[id] = value
    else delete next[id]
    setCoords((cur) => {
      const merged = { ...cur, ...next }
      if (!value) delete merged[id]
      return merged
    })
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
      return true
    } catch {
      return false
    }
  }, [])
  return { coords, save }
}
