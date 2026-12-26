# Backends

DriftLauncher talks to **Last Oasis backends** — the game's own realm/login API, official or community-run. Several are supported in parallel. There is no launcher-specific server.

## Last Oasis backends

These speak the official protobuf API used by the game itself.

| Endpoint | Purpose |
|---|---|
| `POST /Api/Player/LoginWithSteam` | Exchange a Steam ticket for a session token. |
| `POST /Api/JoinRealm/Search` | Search realms with filters. |
| `POST /Api/Realm/GetMap` | Fetch the hex map for a realm (requires character). |
| `POST /Api/Realm/GetMods` | Get the Workshop IDs a realm requires. |
| `POST /Api/Migration/GetWalkerPreferences` | Get the calling character's walker favourites. |
| `POST /Api/Migration/SetWalkerPreference` | Mark a walker as one of the character's favourites. |
| `POST /Api/Migration/DeleteWalkerPreference` | Clear a walker's favourite flag. |

All payloads are protobuf — see `apps/launcher/lo-protos/`. Schemas are also documented in `apps/launcher/lo-protos/openapi.yaml`.

### Multi-backend support

The launcher keeps a list of backend URLs, led by the **built-in** backends — the ones shipped with the launcher, listed in `PINNED_BACKEND_URLS`:

| Backend | Why it's pinned |
|---|---|
| `https://backend-production.last-oasis.com` | Official prod, and the source of truth for your Steam-Last-Oasis identity (the "primary") |
| `https://realmdrift.com` | Community backend shipped by default |

Built-in backends always lead the list, in that order, and have no **Remove** button. `loadPrefs()` re-inserts a missing one on every load, which is how a newly shipped built-in backend reaches installs that already have a config file.

Add or remove your own backends in **Settings → Backends**. Adding a backend probes it with your Steam ticket; if login succeeds the backend is added and a session for it is stored.

A backend that appears since the last run — one you added, or one pinned by a launcher update — is logged into automatically during session restore, so it participates in realm search immediately rather than reporting `NO_SESSION` until reconnected by hand.

#### Realm search fan-out

`api.realms.search(filters)` runs in parallel across every configured backend. The result is:

```ts
{
  realms: Realm[],                     // concatenated, each tagged with .backend
  failures: Array<{                    // per-backend failures
    backend: string
    code: 'NO_SESSION' | 'SESSION_EXPIRED' | 'ERROR'
    message?: string
  }>
}
```

A primary-backend `SESSION_EXPIRED` triggers a redirect to `/login`. Secondary failures are surfaced as warnings only — the user keeps using whichever backends succeeded.

#### Routing follow-ups

Every realm is tagged with the backend URL it came from. Map fetches, mod lookups, walker preference fetches, and game launches all route back to the originating backend so you don't accidentally query the wrong server for realm-specific state.

## Realm mods

`POST /Api/Realm/GetMods` takes a realm ID and returns the Workshop IDs that realm requires. It is the call the game itself makes before joining, so the answer comes from the realm's own backend. An empty list means the realm is vanilla.

- There is no bulk variant, so the launcher sends one request per non-official realm, at most 8 at a time, each with a 10-second timeout.
- Answers are cached in `realm-mods.json` for 10 minutes, keyed by `(backend, realmId)` because different backends can hand out the same numeric realm ID.
- Pressing PLAY always asks again, ignoring the cache age.
- If a lookup fails, the last cached answer is used. With no cached answer the realm is shown as **Mods unknown**, and launching it leaves your active mods unchanged.

A community backend that doesn't implement the endpoint still works; its realms just show as **Mods unknown**.

Launchers up to 0.0.9 used a separate "Drift backend" that collected mod IDs from players' game logs. Newer versions neither contact it nor read the game log for mods.
