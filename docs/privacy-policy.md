# Privacy Policy

_Last updated: 2026-12-26_

DriftLauncher is a free, open-source desktop launcher for *Last Oasis*. This page explains what data the launcher handles, where it goes, and what stays on your machine. The full source code is public at <https://github.com/bibu87/DriftLauncherClient>, so everything described here can be verified.

## Summary

- DriftLauncher has **no accounts, no analytics, no telemetry, and no advertising**.
- The developer of DriftLauncher operates **realmdrift.com**, a community *Last Oasis* backend built into the launcher. When you sign in, it receives the same login data as the official backend: your Steam ID, Steam persona name and a Steam session ticket. It also receives the requests needed to show and join its realms. The developer receives no other data from the launcher.
- The launcher talks only to the services needed to do its job: your local **Steam client**, the **Last Oasis game backends** you have configured, and Steam's public web services.
- Everything else (preferences, favourites, cached data) is stored **locally on your PC** and never uploaded.

## What the launcher sends, and to whom

| Recipient | Data | Purpose |
|---|---|---|
| Your local Steam client (via the Steamworks SDK) | Nothing leaves your PC; the launcher reads your Steam ID, persona name, avatar, Workshop subscriptions and a short-lived auth ticket from the running Steam client. | Sign in with Steam, show your profile, manage Workshop mods. |
| Last Oasis backend(s) — the official backend, the built-in community backend **realmdrift.com** (operated by the developer of DriftLauncher), and any other community backend you add in **Settings → Backends** | Your Steam ID, Steam persona name and a single-use Steam session ticket at login; afterwards the session token the backend issued. | Log in exactly as the game itself does, list realms, look up the mods they require, open realm maps, join realms. The launcher signs in to both built-in backends automatically. Backends you add yourself are operated by third parties; adding one means sending the same login data to them. |
| Steam Web (news feed) | A plain HTTPS request with no personal data. | Show *Last Oasis* announcements. |

Versions up to 0.0.9 also sent a Steam session ticket and the mod IDs seen in your game log to a separate "Drift mod-consensus backend". Later versions do not.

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
- **Community backends you add** — operated by whoever runs them. Only add backends you trust.

## Children

DriftLauncher is a companion tool for a game rated for adults/teens and is not directed at children.

## Changes

Changes to this policy are made in the public repository and dated at the top of this page.

## Contact

Open an issue at <https://github.com/bibu87/DriftLauncherClient/issues>.
