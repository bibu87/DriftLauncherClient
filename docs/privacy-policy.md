# Privacy Policy

_Last updated: 2026-08-25_

DriftLauncher is a free, open-source desktop launcher for *Last Oasis*. This page explains what data the launcher handles, where it goes, and what stays on your machine. The full source code is public at <https://github.com/bibu87/DriftLauncherClient>, so everything described here can be verified.

## Summary

- DriftLauncher has **no accounts, no analytics, no telemetry, and no advertising**.
- The developer of DriftLauncher **does not operate a server and does not receive any data** from the launcher.
- The launcher talks only to the services needed to do its job: your local **Steam client**, the **Last Oasis game backends** you have configured, and the **Drift mod-consensus backend** it is built against.
- Everything else (preferences, favourites, cached data) is stored **locally on your PC** and never uploaded.

## What the launcher sends, and to whom

| Recipient | Data | Purpose |
|---|---|---|
| Your local Steam client (via the Steamworks SDK) | Nothing leaves your PC; the launcher reads your Steam ID, persona name, avatar, Workshop subscriptions and a short-lived auth ticket from the running Steam client. | Sign in with Steam, show your profile, manage Workshop mods. |
| Last Oasis backend(s) — the official backend and any community backend you add in **Settings → Backends** | Your Steam ID, Steam persona name and a single-use Steam session ticket at login; afterwards the session token the backend issued. | Log in exactly as the game itself does, list realms, open realm maps, join realms. Community backends are operated by third parties; adding one means sending the same login data to them. |
| Drift mod-consensus backend | The same Steam session ticket (as an `x-steam-ticket` header) and the Workshop mod IDs observed in your game log for a realm. | Share which mods a realm requires so other players' launchers can pre-install them. |
| Steam Web (news feed) | A plain HTTPS request with no personal data. | Show *Last Oasis* announcements. |

No data is sent anywhere else. The launcher never uploads game saves, chat, screenshots, or files from your PC.

## What is stored on your PC

All of this lives under your Windows user profile (`%APPDATA%`) and can be deleted at any time; the launcher recreates defaults on next start.

- **Preferences** — favourites, recent realms, Quick Play target, read-news state, launch arguments, theme, backend URLs.
- **Session tokens** for each backend, encrypted with Windows DPAPI via Electron's `safeStorage`. Your Steam persona name is stored alongside them in plain text for display.
- **Cached realm-mod records** and a cached copy of your Steam avatar.

The launcher also writes `modinfo.json` files and copies Workshop mod folders into the *Last Oasis* game directory when activating mods before launch. It does not modify game saves or your Steam library otherwise.

## Third parties

- **Valve / Steam** — the launcher uses the Steamworks SDK and reads data from your Steam client. Valve's privacy policy applies to your Steam account: <https://store.steampowered.com/privacy_agreement/>
- **Donkey Crew (Last Oasis)** — the official backend is operated by the game's publisher; their policies apply to your game account.
- **Community backends** — operated by whoever runs them. Only add backends you trust.

## Children

DriftLauncher is a companion tool for a game rated for adults/teens and is not directed at children.

## Changes

Changes to this policy are made in the public repository and dated at the top of this page.

## Contact

Open an issue at <https://github.com/bibu87/DriftLauncherClient/issues>.
