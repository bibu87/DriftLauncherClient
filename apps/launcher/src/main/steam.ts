// steamworks.js ships its own steam_api64.dll alongside the prebuilt NAPI binary.
// No additional SDK setup or node-gyp compilation required.
// Requires Steam to be running; the app ID (903950) is passed explicitly rather
// than left to steamworks.js's steam_appid.txt lookup — see ensureClient().

import type { init as steamInit } from 'steamworks.js'

type SteamClient = ReturnType<typeof steamInit>

const LO_APP_ID = 903950

let client: SteamClient | null = null

// Lazy init: Steam may not be running when the launcher starts. Retry on every
// call so clicking "Retry" after starting Steam actually picks it up instead of
// staying wedged on the first failed module-load attempt.
//
// The module is require()d here rather than imported at the top of the file
// because loading it is itself fallible: the .node binary imports VCRUNTIME140.dll,
// and on a machine without it the require throws. A top-level import turns that
// into an exception during main-module evaluation — before app.whenReady(), with
// no window and no handler — which reads to the user as the launcher failing to
// start. (We now ship vcruntime140.dll app-local, so this should not happen; the
// lazy require is what keeps it recoverable if it ever does.)
function ensureClient(): SteamClient | null {
  if (client) return client
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { init } = require('steamworks.js') as { init: typeof steamInit }
    // Passing the app ID explicitly: with no argument steamworks.js looks for
    // steam_appid.txt in the *working directory*, and a packaged full-trust app
    // (the Microsoft Store build) is not launched with its own install folder as
    // the CWD, so the lookup misses and init fails even with Steam running.
    client = init(LO_APP_ID)
    console.log('[steam] steamworks.js initialized, player:', client.localplayer.getName())
  } catch (err) {
    console.warn('[steam] steamworks unavailable:', (err as Error).message)
  }
  return client
}

export interface SteamTicketResult {
  ticket: string  // hex-encoded auth session ticket
  steamId: string // steam64 ID as decimal string
  name: string    // persona display name
}

export type { SteamClient }

export function isAvailable(): boolean {
  return ensureClient() !== null
}

export function getLocalSteamId64(): string | null {
  const c = ensureClient()
  if (!c) return null
  return c.localplayer.getSteamId().steamId64.toString()
}

export function getClient(): SteamClient | null {
  return ensureClient()
}

export async function getSteamTicket(): Promise<SteamTicketResult> {
  const c = ensureClient()
  if (!c) {
    throw new Error('Steam not available — ensure Steam is running, then try again.')
  }

  const steamIdObj = c.localplayer.getSteamId()
  const name = c.localplayer.getName()
  const steamId = steamIdObj.steamId64.toString()

  // getSessionTicketWithSteamId maps to the old GetAuthSessionTicket call which is what
  // the LO game client uses. getAuthTicketForWebApi requires Steam to be in a full
  // "game running" state and times out when launching outside of Steam.
  // Ticket must stay alive until Steam validates it — handle is intentionally not
  // cancelled here; it expires naturally after ~3 minutes.
  const ticketHandle = await c.auth.getSessionTicketWithSteamId(steamIdObj.steamId64)

  return {
    ticket: ticketHandle.getBytes().toString('hex'),
    steamId,
    name
  }
}
