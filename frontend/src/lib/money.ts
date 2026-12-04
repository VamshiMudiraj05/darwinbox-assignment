/**
 * Exact integer-paise parsing and formatting helpers for INR currency display.
 * Avoids binary floating-point rounding on policy threshold checks.
 */

export const FOOD_DAILY_CAP_PAISE = 80_000
export const TRAVEL_DAILY_CAP_PAISE = 250_000
export const AUTO_APPROVAL_THRESHOLD_PAISE = 150_000

export function parseInrToPaise(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null
  }
  const [rupeesPart, paisePart = ''] = cleaned.split('.')
  const rupees = Number.parseInt(rupeesPart, 10)
  const paise = Number.parseInt(paisePart.padEnd(2, '0'), 10)
  const total = rupees * 100 + paise
  return Number.isSafeInteger(total) && total > 0 ? total : null
}

export function formatPaiseToInr(totalPaise: number): string {
  const sign = totalPaise < 0 ? '-' : ''
  const abs = Math.abs(Math.trunc(totalPaise))
  const rupees = Math.floor(abs / 100)
  const paise = abs % 100
  return `${sign}INR ${rupees.toLocaleString('en-IN')}.${String(paise).padStart(2, '0')}`
}
