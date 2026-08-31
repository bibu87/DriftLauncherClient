// Thin wrapper over `reg.exe query` — no native registry dependency, and it
// behaves the same under MSIX: package registry virtualisation applies to
// writes, while reads merge through to the real hives, so Valve's keys stay
// visible to the Store build.

import { execFileSync } from 'child_process'

export function regQueryValue(key: string, value: string): string | null {
  try {
    const out = execFileSync('reg', ['query', key, '/v', value], {
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    })
    const match = out.match(/REG_(?:SZ|EXPAND_SZ|DWORD)\s+(.+)/)
    const data = match?.[1].trim()
    return data || null
  } catch {
    // key or value missing, or reg.exe unavailable
    return null
  }
}

// REG_DWORD prints as hex ("0x1a2b"); Number() understands the 0x prefix.
export function regQueryDword(key: string, value: string): number | null {
  const raw = regQueryValue(key, value)
  if (raw === null) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}
