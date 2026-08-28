import { existsSync, readFileSync, writeFileSync, readdirSync, rmSync, cpSync, mkdirSync, statSync } from 'fs'
import { execFileSync } from 'child_process'
import { join } from 'path'
import { getClient } from './steam'
import type { ModStatus } from '../shared'

const LO_APP_ID = 903950

// ── Steam library detection ────────────────────────────────────────────────

function findLibraryForApp(appId: number): string | null {
  const steamRoot = findSteamRoot()
  if (!steamRoot) return null
  const vdfPath = join(steamRoot, 'steamapps/libraryfolders.vdf')
  if (!existsSync(vdfPath)) return null
  const content = readFileSync(vdfPath, 'utf8')
  const pathMatches = [...content.matchAll(/"path"\s+"([^"]+)"/g)]
  const libraries = [steamRoot, ...pathMatches.map(m => m[1].replace(/\\\\/g, '\\'))]
  for (const lib of libraries) {
    if (existsSync(join(lib, `steamapps/appmanifest_${appId}.acf`))) return lib
  }
  return null
}

export function findGameDir(): string | null {
  const lib = findLibraryForApp(LO_APP_ID)
  if (!lib) return null
  const dir = join(lib, 'steamapps/common/Last Oasis')
  return existsSync(dir) ? dir : null
}

// Steam records its install path in the registry, which is the only reliable
// source when the user moved it off the default drive. Falls back to the
// standard locations when the query fails (no reg.exe, key absent).
function readSteamPathFromRegistry(): string | null {
  const keys: [string, string][] = [
    ['HKCU\\Software\\Valve\\Steam', 'SteamPath'],
    ['HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'],
  ]
  for (const [key, value] of keys) {
    try {
      const out = execFileSync('reg', ['query', key, '/v', value], {
        encoding: 'utf8',
        timeout: 5000,
        windowsHide: true,
      })
      const match = out.match(/REG_SZ\s+(.+)/)
      const path = match?.[1].trim()
      if (path) return path
    } catch {
      // key missing or reg.exe unavailable — try the next one
    }
  }
  return null
}

// Only a successful lookup is cached. A miss has to stay re-probeable: the
// signed-out footer polls this to notice Steam being installed while the
// launcher is open, and a sticky negative would leave it saying "install
// Steam" forever. A hit cannot go stale short of uninstalling Steam mid-session.
let steamRootCache: string | null = null

export function findSteamRoot(): string | null {
  if (steamRootCache !== null) return steamRootCache
  const candidates = [
    readSteamPathFromRegistry(),
    process.env['ProgramFiles(x86)'] ? join(process.env['ProgramFiles(x86)']!, 'Steam') : null,
    'C:/Program Files (x86)/Steam',
    'C:/Program Files/Steam',
  ].filter(Boolean) as string[]

  for (const p of candidates) {
    if (existsSync(join(p, 'steamapps'))) {
      steamRootCache = p
      return p
    }
  }
  return null
}

export function findWorkshopDir(): string | null {
  const lib = findLibraryForApp(LO_APP_ID)
  if (!lib) return null
  const dir = join(lib, `steamapps/workshop/content/${LO_APP_ID}`)
  return existsSync(dir) ? dir : null
}

export function findGameModsDir(): string | null {
  const gameDir = findGameDir()
  if (!gameDir) return null
  const dir = join(gameDir, 'Mist', 'Content', 'Mods')
  if (!existsSync(dir)) {
    try { mkdirSync(dir, { recursive: true }) } catch { return null }
  }
  return dir
}

// ── modinfo.json helpers — regex only, never JSON.parse/stringify ──────────
// JSON.parse corrupts the large-integer asset hashes in assetsToCook.

function readModinfoField(folder: string, field: 'title' | 'active'): string | null {
  const p = join(folder, 'modinfo.json')
  if (!existsSync(p)) return null
  const content = readFileSync(p, 'utf8')
  const m = content.match(new RegExp(`"${field}"\\s*:\\s*([^,\\n}]+)`))
  return m ? m[1].trim().replace(/^"|"$/g, '') : null
}

function setModinfoActive(folder: string, active: boolean): void {
  const p = join(folder, 'modinfo.json')
  if (!existsSync(p)) return
  let content = readFileSync(p, 'utf8')
  // Use direction-specific patterns (same as the working PS reference script):
  // enabling  → replace false→true only
  // disabling → replace true→false only
  content = active
    ? content.replace(/"active"\s*:\s*false/, '"active": true')
    : content.replace(/"active"\s*:\s*true/, '"active": false')
  writeFileSync(p, content, 'utf8')
}

// ── Workshop item state flags ──────────────────────────────────────────────
// From Steamworks SDK EItemState:
const STATE_SUBSCRIBED       = 1
const STATE_INSTALLED        = 4
const STATE_NEEDS_UPDATE     = 8
const STATE_DOWNLOAD_PENDING = 16
const STATE_DOWNLOADING      = 32

// ── Mod folder checks ──────────────────────────────────────────────────────
// A mod folder only counts once it holds modinfo.json and a .pak. Bare
// directories are common: Steam creates the content folder before it writes
// any files, and an earlier launcher version could cpSync such an empty
// folder into the game dir, where it then looked "installed" forever.

function hasModFiles(folder: string | undefined): boolean {
  if (!folder || !existsSync(join(folder, 'modinfo.json'))) return false
  try {
    return readdirSync(folder).some(f => f.toLowerCase().endsWith('.pak'))
  } catch {
    return false
  }
}

function folderBytes(folder: string): bigint {
  let total = 0n
  try {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const p = join(folder, entry.name)
      if (entry.isDirectory()) total += folderBytes(p)
      else if (entry.isFile()) total += BigInt(statSync(p).size)
    }
  } catch {}
  return total
}

type SteamClient = NonNullable<ReturnType<typeof getClient>>

// True only when Steam is done with the item AND the bytes are on disk.
// STATE_INSTALLED alone is not enough: Steam reports it from its
// appworkshop_<appid>.acf bookkeeping, which still says "installed" after
// the content folder has been deleted by hand — DownloadItem() then
// re-downloads in the background while the flag never drops.
function isWorkshopItemReady(client: SteamClient, itemId: bigint): boolean {
  const state = client.workshop.state(itemId)
  if (state & (STATE_NEEDS_UPDATE | STATE_DOWNLOAD_PENDING | STATE_DOWNLOADING)) return false
  if (!(state & STATE_INSTALLED)) return false
  const info = client.workshop.installInfo(itemId)
  if (!info || !hasModFiles(info.folder)) return false
  return folderBytes(info.folder) >= info.sizeOnDisk
}

// ── Public API ─────────────────────────────────────────────────────────────

export function checkMods(workshopIds: string[]): ModStatus[] {
  const client = getClient()
  const workshopDir = findWorkshopDir()
  const gameModsDir = findGameModsDir()

  return workshopIds.map(id => {
    const itemId = BigInt(id)
    const state = client?.workshop.state(itemId) ?? 0
    const subscribed = (state & STATE_SUBSCRIBED) !== 0
    const upToDate   = (state & STATE_NEEDS_UPDATE) === 0

    // "installed" means the mod's files are present in the game's
    // Mist/Content/Mods folder — an empty directory does not count.
    const gameFolder = gameModsDir ? join(gameModsDir, id) : undefined
    const installed  = hasModFiles(gameFolder)

    // Read modinfo from game folder first, fall back to workshop download folder
    const workshopFolder = client?.workshop.installInfo(itemId)?.folder
      ?? (workshopDir ? join(workshopDir, id) : undefined)
    const folder = installed ? gameFolder : workshopFolder

    const active = folder ? readModinfoField(folder, 'active') === 'true' : false
    const name   = folder ? readModinfoField(folder, 'title') ?? undefined : undefined
    const info   = client?.workshop.installInfo(itemId)

    return {
      workshopId: id,
      installed,
      subscribed,
      active,
      upToDate,
      name,
      sizeBytes: info?.sizeOnDisk !== undefined ? Number(info.sizeOnDisk) : undefined,
    }
  })
}

export async function downloadMods(
  workshopIds: string[],
  onProgress: (workshopId: string, pct: number) => void
): Promise<void> {
  const client = getClient()
  if (!client) throw new Error('Steam not available')

  const pending = new Set(workshopIds)

  for (const id of workshopIds) {
    const itemId = BigInt(id)
    const state = client.workshop.state(itemId)
    if (!(state & STATE_SUBSCRIBED)) await client.workshop.subscribe(itemId)
    // Steam re-downloads even when its bookkeeping says "installed"; that is
    // exactly the case after a user deletes the content folder by hand.
    const accepted = client.workshop.download(itemId, true)
    console.log(`[mods] download ${id}: state=0x${state.toString(16)} accepted=${accepted}`)
  }

  return new Promise((resolve, reject) => {
    const interval = setInterval(() => {
      for (const id of [...pending]) {
        const itemId = BigInt(id)
        const info = client.workshop.downloadInfo(itemId)
        if (info && info.total > 0n) {
          onProgress(id, Number((info.current * 100n) / info.total))
        }
        // Steam sometimes keeps returning download info after the item is
        // complete, and reports STATE_INSTALLED before (or without) writing
        // the files — so completion is decided on disk, not on flags alone.
        if (isWorkshopItemReady(client, itemId)) {
          onProgress(id, 100)
          pending.delete(id)
          console.log(`[mods] download ${id}: complete`)
        }
      }
      if (pending.size === 0) {
        clearInterval(interval)
        resolve()
      }
    }, 500)

    // 10-minute hard timeout
    setTimeout(() => {
      clearInterval(interval)
      if (pending.size > 0) {
        reject(new Error(`Download timed out for: ${[...pending].join(', ')}`))
      }
    }, 10 * 60 * 1000)
  })
}

export function listInstalledMods(): ModStatus[] {
  const workshopDir = findWorkshopDir()
  if (!workshopDir) return []
  let entries: string[]
  try {
    entries = readdirSync(workshopDir)
  } catch {
    return []
  }
  return checkMods(entries.filter(e => /^\d+$/.test(e)))
}

export function listAllMods(): ModStatus[] {
  const client = getClient()
  const workshopDir = findWorkshopDir()
  const gameModsDir = findGameModsDir()
  const idSet = new Set<string>()

  // Steam subscription list
  if (client) {
    try {
      for (const id of client.workshop.getSubscribedItems()) idSet.add(id.toString())
    } catch {}
  }

  // Workshop download directory — skip folders Steam no longer considers
  // subscribed. Steam leaves the directory in place after an unsubscribe until
  // the next game launch, and we don't want those orphans in the listing.
  if (workshopDir) {
    try {
      for (const e of readdirSync(workshopDir)) {
        if (!/^\d+$/.test(e)) continue
        if (client) {
          const state = client.workshop.state(BigInt(e))
          if ((state & STATE_SUBSCRIBED) === 0) continue
        }
        idSet.add(e)
      }
    } catch {}
  }

  // Game mods folder — catches mods installed here but not in subscription list
  if (gameModsDir) {
    try {
      for (const e of readdirSync(gameModsDir)) {
        if (/^\d+$/.test(e)) idSet.add(e)
      }
    } catch {}
  }

  return checkMods([...idSet])
}

export function removeMod(workshopId: string): void {
  // Remove from the game's Mods folder (uninstall from game)
  const gameModsDir = findGameModsDir()
  if (gameModsDir) {
    const folder = join(gameModsDir, workshopId)
    if (existsSync(folder)) rmSync(folder, { recursive: true, force: true })
  }
}

export async function subscribeMod(workshopId: string): Promise<void> {
  const client = getClient()
  if (!client) throw new Error('Steam not available')
  await client.workshop.subscribe(BigInt(workshopId))
}

export async function unsubscribeMod(workshopId: string): Promise<void> {
  const client = getClient()
  if (client) await client.workshop.unsubscribe(BigInt(workshopId))
  // Remove local files immediately — Steam only cleans up on next game exit
  removeMod(workshopId)
}

export function toggleMod(workshopId: string, active: boolean): void {
  // checkMods reads `active` from the game folder when the mod is installed
  // there, falling back to the workshop folder otherwise. Update both so the
  // toggle is visible regardless of which path checkMods picks.
  const workshopDir = findWorkshopDir()
  if (workshopDir) setModinfoActive(join(workshopDir, workshopId), active)
  const gameModsDir = findGameModsDir()
  if (gameModsDir) setModinfoActive(join(gameModsDir, workshopId), active)
}

export function activateMods(targetIds: string[], workshopDir: string): void {
  const targetSet = new Set(targetIds)
  const gameModsDir = findGameModsDir()

  // Workshop dir — set active flags
  let workshopEntries: string[] = []
  try { workshopEntries = readdirSync(workshopDir) } catch {}
  for (const entry of workshopEntries) {
    setModinfoActive(join(workshopDir, entry), targetSet.has(entry))
  }

  if (gameModsDir) {
    // Copy target mods from workshop dir into game dir if they are missing.
    // This restores mods that were removed from the game folder without
    // requiring a full re-download from Steam. A game folder without files
    // (see hasModFiles) is treated as missing and replaced.
    for (const id of targetIds) {
      const gamePath = join(gameModsDir, id)
      const workshopPath = join(workshopDir, id)
      if (hasModFiles(gamePath)) continue
      if (!hasModFiles(workshopPath)) {
        console.warn('[mods] workshop folder not ready, cannot install:', id)
        continue
      }
      try {
        if (existsSync(gamePath)) rmSync(gamePath, { recursive: true, force: true })
        cpSync(workshopPath, gamePath, { recursive: true })
        console.log('[mods] copied to game dir:', id)
      } catch (e) {
        console.warn('[mods] failed to copy to game dir:', id, (e as Error).message)
      }
    }

    // Set active flags for everything now in game dir
    let gameEntries: string[] = []
    try { gameEntries = readdirSync(gameModsDir) } catch {}
    for (const entry of gameEntries) {
      setModinfoActive(join(gameModsDir, entry), targetSet.has(entry))
    }
  }
}
