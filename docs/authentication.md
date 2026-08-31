# Authentication

DriftLauncher uses **Steam-based authentication only**. There is no username/password login. The launcher gets a session ticket from your running Steam client and exchanges it with the Last Oasis backend for an LO session token.

## Flow

```
┌────────────┐  1. getTicket    ┌──────────────────┐
│  Steam     │ ◄──────────────  │  DriftLauncher   │
│  client    │                  │  (main process)  │
│            │ ──ticket+steamId ►│                 │
└────────────┘                  └────────┬─────────┘
                                         │
                          2. LoginWithSteam (protobuf)
                                         │
                                         ▼
                              ┌──────────────────────┐
                              │ Last Oasis backend   │
                              │ (one or more)        │
                              └──────────┬───────────┘
                                         │
                            token / motd / ban info
                                         │
                                         ▼
                              ┌──────────────────────┐
                              │  Encrypted session   │
                              │  written to disk     │
                              └──────────────────────┘
```

## Step 1 — Steam ticket

Implemented in [`steam.ts`](../apps/launcher/src/main/steam.ts).

- The Steamworks SDK (`steamworks.js`) is initialised lazily for App ID **903950**.
- `getSessionTicketWithSteamId()` returns a hex-encoded auth ticket plus your Steam ID and persona name.
- Tickets expire roughly 3 minutes after issue. The launcher does not cancel them; they expire naturally.
- Init fails when Steam isn't running — but also when nobody is logged into Steam, or the logged-in account doesn't own Last Oasis (`SteamAPI_Init` refuses an unowned app), so an init failure alone never says which. Rather than holding the user on the boot screen, the launcher hands them the app shell signed out (see below) — every sign-in attempt from there runs a fresh init.

## Running signed out

Steam is required to *play*, not to open the launcher. When init fails, `useSteamAuth` reports the distinct status `signed-out` (as opposed to `error`, which is any other sign-in failure and still offers **Retry**), and the boot screen routes to `/news` inside the normal shell:

- **News** and **Changelog** work — news comes from the Steam Web API over plain HTTP, so it needs no Steam client. **Settings** works too.
- **Realms** and **Mods** are shown but inert, with a padlock; `RequireSession` in `App.tsx` bounces their routes back to `/news`.
- A footer bar carries a single action, bottom right. Its message comes from `steam:status`, which names the first missing prerequisite for a Steam sign-in, in order: `installed` (registry `SteamPath` / `InstallPath`, then the default install directories), `running` (Steam's `ActiveProcess` pid, verified alive), `loggedIn` (`ActiveUser` non-zero) and `sessionReady` (a live `steamworks.js` init, which additionally requires the logged-in account to *own* Last Oasis). `sessionReady` alone proves all four; the registry checks exist because `SteamAPI_Init` failure must never be reported as "Steam is not running" — Store certification ran Steam under an account without Last Oasis, saw exactly that message, and failed 10.1.2.10 with "launcher cannot detect Steam even when Steam is running". The footer carries exactly one action, and only ever one that can succeed: **Install Steam** (not installed), **Start Steam** (installed, not running) and **Open Steam** (running, nobody logged in) — both spawn `steam.exe` directly, because the `steam://` protocol handler is only registered on Steam's first run and a fresh install would click into silence — **View Last Oasis on Steam** (logged in, account doesn't own the game), or **Sign in with Steam** once `sessionReady` is true. The status is re-read on mount, on every window focus, and on a 5-second poll while signed out — Steam boots and logs in inside its own windows, so the footer walks itself through installed → running → logged in without the user alt-tabbing back. The Steamworks init is only attempted once the registry says running-and-logged-in, so the poll doesn't log a failed init every tick; sign-in itself always makes a real attempt.

To exercise this on a machine that does have Steam, set `VITE_DEV_STEAM` to `missing`, `stopped`, `logged-out` or `unowned` before `pnpm dev` (or `localStorage['drift:dev-steam']` at runtime) — one per footer state. Dev builds only.

## Step 2 — Last Oasis login

Implemented in [`lo.ts`](../apps/launcher/src/main/lo.ts) and orchestrated by [`useSteamAuth.ts`](../apps/launcher/src/renderer/hooks/useSteamAuth.ts).

- The renderer calls `api.lo.login(backend, { ticket, steamId, name })`.
- The main process encodes a `LoginWithSteam` protobuf with:
  - `uniqueNetId = "STEAM:" + steamId`
  - `steamName`
  - `steamSessionTicket` (the hex ticket)
  - `createNewSession = true`
- It POSTs to `{backend}/Api/Player/LoginWithSteam` with content-type `application/x-protobuf`.
- The response yields either a session token (success) or a ban payload (`message`, `bannedUntil`).

### Headers

Every authenticated LO request sends:

| Header | Value |
|---|---|
| `Content-Type` | `application/x-protobuf` |
| `Accept` | `application/x-protobuf` |
| `User-Agent` | `Mist/++UE4+Release-4.25-CL-0 Windows/10.0.26200.1.768.64bit` |
| `x-auth-token` | JSON: `{ "type": "...", "token": "...", "realmId": "...", "characterId": "..." }` |

## Step 3 — Multi-backend probing

DriftLauncher supports more than one Last Oasis backend simultaneously. By default the only configured backend is the official prod URL (`https://backend-production.last-oasis.com`); users can add community backends in **Settings → Backends**.

Login fans out to **every** configured backend in parallel:

- **Primary (prod) backend:** if it fails, the whole login fails. The user sees an error.
- **Secondary backends:** failures become non-fatal warnings; the launcher proceeds with whatever logins did succeed.

The first Steam ticket is used for the prod backend. Each secondary backend gets its own freshly-acquired ticket (Steamworks tickets are single-shot for some backends).

## Step 4 — Session persistence

Implemented in [`session.ts`](../apps/launcher/src/main/session.ts).

- Tokens are encrypted via Electron's [`safeStorage`](https://www.electronjs.org/docs/latest/api/safe-storage) and stored as base64 in `%APPDATA%\DriftLauncher\drift-session.json`.
- The store schema is `sessions: Record<backendUrl, { tokenEncrypted, playerName, motd }>`.
- On startup the launcher tries to decrypt and restore each session. If decryption fails (e.g. OS-level keychain unavailable, profile change), the entry is dropped and the user re-authenticates.
- Old single-session stores are auto-migrated into the multi-backend layout.

### Session expiry

- An LO HTTP `403` from any handler is treated as **session expired**: the session is cleared, the renderer is told `SESSION_EXPIRED`, and (if it's the primary backend) the user is redirected to `/login`.
- Calling `api.session.clear(backend?)` removes one or all stored sessions.

## Failure cases

| Symptom | Cause | Fix |
|---|---|---|
| "Could not initialise Steam" | Steam not running, nobody logged into Steam, the account doesn't own Last Oasis, or a previous DriftLauncher process is still holding the SDK. | The signed-out footer names the missing prerequisite. If all four are met, restart DriftLauncher. |
| "Banned" status with expiry date | Your Steam account is banned on that backend. | Wait out the ban or contact backend admins. |
| "Session expired" mid-session | LO backend invalidated the token (crash, restart, manual revoke). | The launcher auto-clears and bounces to login. |
| Secondary backend warning on login | A community backend is offline or rejected the ticket. | Other backends still work. Check **Settings → Backends**. |

## Security model

- Steam tickets and LO tokens never touch the renderer. They live in main-process memory and the encrypted store.
- The renderer only ever sees a boolean "logged in" flag, the player name, and MOTD.
- All HTTPS traffic uses standard TLS. There is no certificate pinning.
- The Drift mod-consensus service identifies clients via the same Steam ticket, sent in an `x-steam-ticket` header.
