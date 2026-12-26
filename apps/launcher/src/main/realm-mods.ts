import axios from 'axios'
import Store from 'electron-store'
import { decodeRealmGetModsResponse, encodeRealmGetModsRequest, postLoProtobuf } from './lo'
import { loadSession } from './session'
import type { RealmModRecord, RealmRef } from '../shared'

// Which Workshop mods each realm runs, asked of the realm's own LO backend
// (/Api/Realm/GetMods — the same call the game makes before joining). The store
// is only a cache: it spares the backends a request per realm on every refresh
// and keeps the last known answer when a lookup fails.
const store = new Store<{ records: RealmModRecord[] }>({
  name: 'realm-mods',
  defaults: { records: [] },
})

const CACHE_TTL_MS = 10 * 60 * 1000
const REQUEST_TIMEOUT_MS = 10_000
// There is no bulk endpoint, so a refresh costs one request per realm.
const MAX_CONCURRENT = 8

// Realm IDs are only unique within a single LO backend.
const keyOf = (r: RealmRef): string => `${r.backend} ${r.realmId}`

function loadCache(): Map<string, RealmModRecord> {
  // Records without fetchedAt were written by launchers up to 0.0.9, which got
  // them from game logs via a separate service. Don't mix them in.
  const records = store.get('records').filter(r => typeof r.fetchedAt === 'number')
  return new Map(records.map(r => [keyOf(r), r]))
}

async function fetchRealmMods({ backend, realmId }: RealmRef): Promise<RealmModRecord | null> {
  try {
    const body = await encodeRealmGetModsRequest(realmId)
    const token = loadSession(backend)?.token
    const res = await postLoProtobuf(backend, '/Api/Realm/GetMods', body, { token }, REQUEST_TIMEOUT_MS)
    return { backend, realmId, workshopIds: await decodeRealmGetModsResponse(res), fetchedAt: Date.now() }
  } catch (err) {
    const reason = axios.isAxiosError(err) ? err.response?.status ?? err.code : (err as Error).message
    console.warn(`[realm-mods] lookup failed for ${backend}#${realmId}: ${reason}`)
    return null
  }
}

/**
 * Mod lists for the given realms. `fresh` bypasses the cache TTL (used right
 * before launch). A failed lookup falls back to the last known answer; a realm
 * with neither is absent from the result, meaning "unknown" — not "no mods".
 */
export async function getRealmMods(realms: RealmRef[], fresh = false): Promise<RealmModRecord[]> {
  const cache = loadCache()
  const now = Date.now()
  const queue = realms.filter(r => {
    const hit = cache.get(keyOf(r))
    return fresh || !hit || now - hit.fetchedAt > CACHE_TTL_MS
  })

  const fetched: RealmModRecord[] = []
  const worker = async (): Promise<void> => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const record = await fetchRealmMods(next)
      if (record) fetched.push(record)
    }
  }
  await Promise.all(Array.from({ length: MAX_CONCURRENT }, worker))

  // Re-read before writing: another call may have stored results meanwhile.
  const merged = loadCache()
  for (const record of fetched) merged.set(keyOf(record), record)
  if (fetched.length > 0) store.set('records', [...merged.values()])

  return realms.flatMap(r => merged.get(keyOf(r)) ?? [])
}

export function clearRealmMods(): number {
  const count = store.get('records').length
  store.set('records', [])
  return count
}
