import React from 'react'

interface Release {
  version: string
  date: string
  entries: { type: 'added' | 'changed' | 'fixed'; text: string }[]
}

const RELEASES: Release[] = [
  {
    version: '0.0.10',
    date: '2026-12-26',
    entries: [
      { type: 'changed', text: 'The mods a realm needs now come from the realm itself, the same way the game asks for them. Modded realms are recognised even if nobody using the launcher has played there before, and the list is checked again every time you press PLAY' },
      { type: 'changed', text: 'The launcher no longer reads mods from the game log or reports them to a separate Drift server. That server is no longer contacted at all' },
      { type: 'changed', text: 'The realm list appears straight away, with mods filled in a moment later' },
      { type: 'fixed', text: 'A realm whose mods cannot be looked up is now marked "Mods unknown" instead of being passed off as vanilla, and launching it leaves your active mods as they are instead of switching them all off' },
      { type: 'changed', text: 'The privacy policy now states that realmdrift.com, one of the two built-in backends, is run by the developer of the launcher' },
    ],
  },
  {
    version: '0.0.9',
    date: '2026-08-31',
    entries: [
      { type: 'fixed', text: 'The launcher no longer claims Steam is not running when it actually is. Signing in needs four things — Steam installed, Steam running, an account logged into Steam, and that account owning Last Oasis — and the bar along the bottom now says which one is missing instead of blaming the wrong one' },
      { type: 'fixed', text: 'A freshly installed Steam that has never been started is now recognised. The launcher used to look for a folder Steam only creates on its first run, so it told people who had just installed Steam to install Steam' },
      { type: 'changed', text: 'The signed-out bar always carries the one button that actually helps: Install Steam, Start Steam (which launches Steam directly and works even before Steam has ever run), Open Steam to log in, or View Last Oasis on Steam when the logged-in account does not own the game' },
      { type: 'changed', text: 'While signed out, the launcher re-checks Steam every few seconds — install it, start it or log in, and the bar moves on by itself instead of waiting for a switch back to the launcher' },
    ],
  },
  {
    version: '0.0.8',
    date: '2026-08-28',
    entries: [
      { type: 'fixed', text: 'The launcher no longer closes itself at startup on a machine without the Visual C++ 2015-2022 runtime. It needed that runtime to talk to Steam and loaded it before drawing anything, so the window never appeared. The runtime now ships with the launcher' },
      { type: 'fixed', text: 'Sign-in no longer depends on which folder the launcher was started from, which could stop it finding Steam on some installs' },
      { type: 'changed', text: 'The launcher now opens without Steam instead of stopping at the sign-in screen. News, the changelog and settings work signed out; Realms and Mods stay visible but locked. A bar along the bottom says what is missing — Steam not installed, Steam not running, or just not signed in — and carries the one button that helps: Install Steam, or Sign in with Steam' },
      { type: 'fixed', text: 'Steam is now found when it is installed somewhere other than the default folder — its location is read from the registry, so mod downloads and game launching work on a second drive instead of the launcher behaving as though Steam were absent' },
    ],
  },
  {
    version: '0.0.7',
    date: '2026-08-27',
    entries: [
      { type: 'fixed', text: 'Mods deleted from disk are now actually re-downloaded before the game starts — Steam kept reporting a deleted Workshop item as installed, so the launcher declared the download finished instantly and launched the game while Steam was still writing the files. Download completion is now decided by the files on disk, not Steam\'s bookkeeping' },
      { type: 'fixed', text: 'An empty mod folder left behind in Mist/Content/Mods no longer counts as an installed mod — it is replaced from the Workshop copy at activation, so a realm\'s mods can no longer be silently skipped' },
    ],
  },
  {
    version: '0.0.6',
    date: '2026-08-25',
    entries: [
      { type: 'fixed', text: 'Realm mod detection now works when the game logs to Mist_2.log instead of Mist.log — Unreal falls back to a numbered log when Mist.log is locked by a hung previous instance, a second running copy, or the LO Modkit editor, and the launcher used to tail the stale file and miss the realm\'s required mods. It now picks the log whose session started with this launch, and waits up to 90 seconds for it to appear' },
      { type: 'fixed', text: 'The realm map no longer renders upside down — tile rows are now drawn with north at the top to match in-game coordinates, and the hex stagger was corrected so neighbouring tiles stay adjacent' },
    ],
  },
  {
    version: '0.0.5',
    date: '2026-08-15',
    entries: [
      { type: 'fixed', text: 'Your Steam profile picture now shows up reliably — Steam rate-limits the profile lookup, and a single throttled request used to leave the placeholder initial in place for the whole session. The avatar is now cached between launches, retried with backoff, and shared across duplicate lookups' },
      { type: 'fixed', text: 'Realm mod detection no longer reports your own client-side mods as required by the realm — mods the realm had explicitly rejected were being scraped from the game log alongside the genuinely required ones' },
    ],
  },
  {
    version: '0.0.4',
    date: '2026-08-11',
    entries: [
      { type: 'added', text: 'realmdrift.com ships as a second built-in backend — realm search fans out to it alongside the official backend with no setup, and it is added automatically on update' },
      { type: 'changed', text: 'Built-in backends lead the list in Settings → Backends and can no longer be removed; the official backend is badged Primary and the rest Built-in' },
      { type: 'fixed', text: 'Backends without a stored session are now logged in during startup — previously a newly added backend reported "no session" in realm search until you reconnected it by hand in Settings' },
    ],
  },
  {
    version: '0.0.3',
    date: '2026-05-08',
    entries: [
      { type: 'added', text: 'Joining a realm now boots the game directly into that realm via -LoginRealmID instead of dropping you on the in-game realm picker' },
      { type: 'changed', text: 'A ban on a single backend now surfaces as a dismissible toast on the realm browser; the launcher only blocks at the ban screen when every configured backend rejects the login' },
      { type: 'changed', text: 'The full-ban screen now has a "Manage backends" shortcut that jumps straight to Settings → Backends so you can add a community backend without reinstalling' },
      { type: 'fixed', text: 'Workshop mods reported by Steam as needing an update are now re-downloaded before launch — previously a stale mod could slip through and cause desyncs or kicks on strict modded servers' },
      { type: 'fixed', text: 'Realm-mod cache and IPC are now keyed by (backend, realmId) so realms with the same numeric ID on different LO backends no longer share or overwrite each other\'s mod lists' },
    ],
  },
  {
    version: '0.0.2',
    date: '2026-04-28',
    entries: [
      { type: 'added', text: 'Realm map walker sidebar — every walker stationed on the realm shown with species icon, owner, and tile location' },
      { type: 'added', text: 'Walker filters: search by name/owner/species, filter by walker type, and a favourites-only toggle' },
      { type: 'added', text: 'Favourite walker star pulled from the in-game walker preferences — click to toggle, syncs back to the LO backend' },
      { type: 'added', text: 'Click a walker in the sidebar to scroll the map to its tile and highlight it with an amber ring' },
      { type: 'added', text: 'News section in the left sidebar — Last Oasis announcements pulled directly from Steam, refreshed on launch and every 15 minutes' },
      { type: 'added', text: 'Unread badge on the News nav entry; per-item checkboxes and "Mark all read" for bulk read tracking' },
      { type: 'added', text: '"Open on Steam" button on news items launches the original article in the default browser' },
      { type: 'fixed', text: 'Realm map species dropdown now renders with a dark backdrop in all themes (replaced the native popup that ignored CSS color overrides on Windows)' },
    ],
  },
  {
    version: '0.0.1',
    date: '2026-04-24',
    entries: [
      { type: 'added', text: 'Server browser with Official, Vanilla, and Modded server classification' },
      { type: 'added', text: 'Favourites and recently played server tabs' },
      { type: 'added', text: 'Automatic mod downloading and activation before joining a modded server' },
      { type: 'added', text: 'Mod manager — enable/disable, update, and remove installed workshop mods' },
      { type: 'added', text: 'Game process monitoring and workshop ID discovery from game logs' },
      { type: 'added', text: 'Drift backend overlay: modded realm detection and mod reporting' },
      { type: 'added', text: 'Settings: launch arguments, EAC toggle, theme' },
      { type: 'added', text: 'Steam authentication with session persistence' },
    ],
  },
]

const typeStyle: Record<Release['entries'][number]['type'], string> = {
  added: 'bg-green-900/50 text-green-300',
  changed: 'bg-blue-900/50 text-blue-300',
  fixed: 'bg-amber-900/50 text-amber-300',
}

export default function ChangelogPage(): React.JSX.Element {
  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-4 border-b border-gray-800">
        <h1 className="text-lg font-semibold">Changelog</h1>
      </div>

      <div className="flex-1 overflow-auto px-6 py-6">
        <div className="max-w-2xl flex flex-col gap-8">
          {RELEASES.map(release => (
            <div key={release.version}>
              <div className="flex items-baseline gap-3 mb-3">
                <span className="text-base font-bold text-white">v{release.version}</span>
                <span className="text-xs text-gray-500">{release.date}</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {release.entries.map((e, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm">
                    <span className={`mt-0.5 px-1.5 py-0.5 rounded text-xs font-medium flex-shrink-0 capitalize ${typeStyle[e.type]}`}>
                      {e.type}
                    </span>
                    <span className="text-gray-300">{e.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
