import type { Units } from './types'

export const FT = 0.3048

export function toFeet(value: number, units: Units): number {
  return units === 'm' ? value / FT : value
}

export function fromFeet(feet: number, units: Units): number {
  return units === 'm' ? feet * FT : feet
}

export function formatLen(feet: number, units: Units): string {
  if (units === 'm') return `${(feet * FT).toFixed(2)} m`
  const sign = feet < 0 ? '-' : ''
  const abs = Math.abs(feet)
  const whole = Math.floor(abs)
  const inches = Math.round((abs - whole) * 12)
  if (inches === 12) return `${sign}${whole + 1} ft`
  return inches ? `${sign}${whole} ft ${inches} in` : `${sign}${whole} ft`
}
