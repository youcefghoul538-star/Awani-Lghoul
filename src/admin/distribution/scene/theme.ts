import type { PointStatus } from '../model'

export const COLORS = {
  land: '#14294d',
  landAlt: '#172e55',
  landWithPoints: '#1d3d70',
  hover: '#2a558f',
  selected: '#3169ab',
  side: '#0a1730',
  border: '#4f78b8',
  coast: '#8cc4ff',
  highlight: '#d6ecff',
}

export const STATUS_COLOR: Record<PointStatus, string> = {
  active: '#4ea8ff',
  prospect: '#9df2e6',
  inactive: '#7d8ba3',
}

/** Height of the extruded territory. */
export const LAND_DEPTH = 0.16
/** How far the selected territory rises; markers standing on it rise with it. */
export const SELECTED_LIFT = 0.05
