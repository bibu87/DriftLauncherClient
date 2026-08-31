# Build & Release

DriftLauncher is built with `electron-vite` and packaged with `electron-builder`. All commands run from the repo root.

## Prerequisites

- Node.js 20+
- pnpm 9+
- Steam running (for development — Steamworks SDK init)
- Last Oasis installed via Steam (App ID `903950`)

## Install dependencies

```bash
pnpm install
```

This installs `apps/launcher` and its dependencies.

## Development

```bash
pnpm --filter launcher dev
```

Starts:

- The Vite dev server for the renderer with HMR.
- An Electron main-process bundle in watch mode.
- A preload bundle in watch mode.

The Electron window launches automatically once the bundles are ready. The window is connected to Steam (must be running) and uses your real Steam identity — there's no offline mode.

### Dev-only flags

- `LOG_LEVEL=debug` — verbose protobuf dumps in the LO HTTP client.
- `DRIFT_BACKEND_URL=...` — point the Drift mod-consensus client at a different host.

Set these in your shell before `pnpm --filter launcher dev`.

### Type checking

```bash
pnpm --filter launcher typecheck
```

Runs `tsc --noEmit` against both `tsconfig.json` (renderer/preload) and `tsconfig.node.json` (main + scripts).

## Building bundles

```bash
pnpm --filter launcher build
```

Compiles main, preload, and renderer into `apps/launcher/out/`. This is a no-package build — useful for sanity checks before running `dist`.

## Regenerating the icon

```bash
pnpm --filter launcher icon
```

Runs `apps/launcher/scripts/generate-icon.js`, which rasterises `src/renderer/assets/drift_launcher.svg` into a multi-size `.ico` at `resources/icon.ico` (sizes 16, 24, 32, 48, 64, 128, 256). Run this after editing the SVG; commit the resulting `.ico`.

## Packaging a Windows release

```bash
pnpm --filter launcher dist
```

Runs `electron-vite build` then `electron-builder`. Output lands in `apps/launcher/dist/`:

- `DriftLauncher-<version>-win-x64-Setup.exe` — NSIS installer.
- `DriftLauncher-<version>-win-x64.exe` — single-file portable build.
- `DriftLauncher-<version>-win-x64.zip` — zipped unpacked build.

The `dist` step bundles:

- Compiled main / preload / renderer bundles (`out/**`)
- `resources/icon.ico`
- `package.json` (for app metadata)
- `steam_api64.dll` and `steam_appid.txt` (extra files at app root)
- `apps/launcher/lo-protos/` (extra resource at `lo-protos/`)
- `node_modules/steamworks.js/` (asar-unpacked so the native module loads)

GitHub Releases builds are **unsigned**. Browsers and Windows SmartScreen will warn on download and first run. The Microsoft Store build (below) is signed by Microsoft and does not have this problem.

## Microsoft Store build

The Store distributes DriftLauncher as an MSIX package that Microsoft signs on submission — no SmartScreen, no publisher certificate of our own, and updates are pushed by the Store.

```bash
pnpm --filter launcher dist:store
```

Runs `electron-vite build` then `electron-builder --win appx`. Output: `apps/launcher/dist/DriftLauncher-<version>-win-x64-store.appx`. The package is deliberately left unsigned; Partner Center signs it.

### Configuration

Everything lives under `"build.appx"` in `apps/launcher/package.json`:

| Field | Value | Where it comes from |
|---|---|---|
| `identityName` | `Package/Identity/Name` | Partner Center → your app → **Product management → Product identity** |
| `publisher` | `Package/Identity/Publisher` (`CN=<GUID>`) | same page |
| `publisherDisplayName` | `Package/Properties/PublisherDisplayName` | same page — must match exactly |
| `applicationId` | `DriftLauncher` | fixed; the app's ID inside the package |
| `customManifestPath` | `appx-manifest.xml` | our manifest template (see below) |
| `minVersion` / `maxVersionTested` | `10.0.17763.0` / `10.0.26100.0` | Windows 10 1809+ |

The three identity values must match Partner Center **exactly** or the upload is rejected. They are not secrets (they end up in the public manifest), so they are committed.

### Manifest template

`apps/launcher/resources/appx-manifest.xml` replaces electron-builder's stock template. It is now functionally identical to the stock one and is kept only so the decisions below stay documented in the file itself.

#### The MSVC runtime (why 0.0.7 failed certification)

0.0.7 declared a `PackageDependency` on **`Microsoft.VCLibs.140.00.UWPDesktop`**, on the assumption that it supplied the MSVC runtime the `steamworks.js` native module needs. It does not. That framework package ships the UWP variants — `vcruntime140_app.dll`, `msvcp140_app.dll` — and the module imports plain `VCRUNTIME140.dll`, which nothing in the package graph provided. On certification's clean OS image the `.node` failed to load and the process died during startup, before any window existed; the report came back as **"the product crashes at launch" (10.1.2.10 Functionality)**.

Since 0.0.8 the runtime is shipped app-local instead (`apps/launcher/vendor/vcruntime140.dll`, see that folder's README for provenance and placement) and the dependency is gone. Do not re-add it.

#### Write virtualisation (why the Store build behaves differently)

A packaged full-trust app has its writes under `%APPDATA%` / `%LOCALAPPDATA%` and `HKCU` redirected into the package's `LocalCache` (`%LOCALAPPDATA%\Packages\<PackageFamilyName>\LocalCache\`). Reads are merged, so the app still sees the real files; only new/modified files are redirected. Child processes inherit the redirection. Turning this off requires the restricted capability `unvirtualizedResources`, which Microsoft's capability docs reserve for "desktop PC games published by Microsoft and our partners" — certification denied it for DriftLauncher twice (August 2026), so the Store build runs with virtualisation **enabled**. Do not re-add it; it will be denied again.

What that means in practice for the Store build only (the GitHub `.exe` build is unaffected):

| Write | Where it lands |
|---|---|
| Launcher preferences / sessions (`%APPDATA%\launcher`) | Real location if the files already exist (e.g. the user ran the GitHub build before), otherwise `LocalCache\Roaming\launcher` — either way the launcher reads them back normally |
| Mod folder toggles in the Steam library | Real location — not an AppData path, so not virtualised |
| Game `GameUserSettings.ini` / `Mist.log` written by the game the launcher spawned | Real location. Verified 2026-08-27 on a dev-mode registration of the Store build (community backend, `-LoginRealmID` forwarded): the game created a fresh `Saved\Logs\Mist.log` and rewrote `Saved\Config\WindowsClient\GameUserSettings.ini` in the real `%LOCALAPPDATA%\Mist`, and `LocalCache` stayed completely empty. Files the game creates are *not* redirected in practice, so nothing diverges from Steam-launched sessions. If this ever regresses, the launcher still finds the log via the merged view. |
| Saves | Server-side; unaffected |

The capability was declared through `build.appx.capabilities` (now `["runFullTrust"]` only) plus `desktop6:FileSystemWriteVirtualization` / `RegistryWriteVirtualization` elements in the manifest; both were removed in 0.0.7.

### Store tiles

```bash
pnpm --filter launcher store-assets
```

Runs `scripts/generate-store-assets.js`, which renders the SVG icon into `resources/appx/` — every tile the Store requires (`StoreLogo`, `Square44x44Logo`, `Square71x71Logo`, `Square150x150Logo`, `Square310x310Logo`, `Wide310x150Logo`) at scale 100–400 plus the `targetsize` icon set. Run after editing the SVG; commit the PNGs.

### Listing images

```bash
pnpm --filter launcher store-listing
```

Runs `scripts/generate-store-listing.js`: upscales `docs/screenshots/*.png` to 1366×854 (Partner Center's minimum width for desktop screenshots is 1366) and renders a 300×300 Store logo, into `apps/launcher/dist/store-listing/`. Upload order: realms, realm map, mods, news, settings, changelog.

### Testing a Store build locally

An unsigned MSIX cannot be installed, and signing it with a self-signed certificate means trusting that certificate machine-wide. The simpler route is Developer Mode's loose-layout registration, which runs the exact package contents under a real package identity:

```powershell
# 1. Unpack (appx entries are URL-encoded — decode "%20" in file names afterwards)
Expand-Archive .\dist\DriftLauncher-<version>-win-x64-store.appx .\dist\store-layout
# 2. Register (requires Settings → For developers → Developer Mode)
Add-AppxPackage -Register .\dist\store-layout\AppxManifest.xml
# 3. Launch from Start, or:
Start-Process "shell:AppsFolder\<PackageFamilyName>!DriftLauncher"
# 4. Remove when done
Get-AppxPackage -Name "<identityName>" | Remove-AppxPackage
```

`Get-AppxPackage -Name "<identityName>"` shows the `PackageFamilyName`. `tasklist /apps` confirms the launcher is running with package identity.

### Submitting

1. Bump the version (the Store rejects a package whose version is not higher than the last submitted one; the fourth component must stay `0`, which electron-builder guarantees).
2. `pnpm --filter launcher dist:store`.
3. Partner Center → the app → **Start a new submission** → **Packages** → upload the `.appx`.
4. Fill in the listing: description and screenshots, the privacy policy URL (<https://github.com/bibu87/DriftLauncherClient/blob/main/docs/privacy-policy.md>), age rating questionnaire, restricted-capability justifications, pricing (free) and markets. In **Notes for certification**, explain that signing in, mods and play require a Steam client that is running, logged in, and whose account **owns Last Oasis (a paid game)** — a tester without a license cannot get past sign-in, by design, not by defect. Without those prerequisites the launcher still runs: News, Changelog and Settings work signed out, and the footer names the specific missing prerequisite (install / start / log in / own the game) rather than claiming Steam is absent.
5. Submit. Certification typically takes 1–3 business days; the first submission may bounce with questions, since a third-party game launcher is unusual for the Store.

Publish the same version to GitHub Releases (`pnpm --filter launcher dist`) so both channels stay in step.

## Versioning

The version comes from `apps/launcher/package.json` (`"version"` field). `electron-builder` substitutes it into the artifact name (`DriftLauncher-${version}-${os}-${arch}.${ext}`).

To cut a release:

1. Bump the `version` field in `apps/launcher/package.json`.
2. Update `apps/launcher/src/renderer/pages/ChangelogPage.tsx` with the new entry.
3. Commit, tag, push.
4. Run `pnpm --filter launcher dist` and upload the artefacts to GitHub Releases.
5. Run `pnpm --filter launcher dist:store` and submit the `.appx` in Partner Center (see [Microsoft Store build](#microsoft-store-build)).

## Project structure recap

```
apps/launcher/
├── electron.vite.config.ts   # main / preload / renderer bundle config
├── lo-protos/                # Last Oasis .proto files + openapi.yaml
├── postcss.config.js         # Tailwind / autoprefixer
├── tailwind.config.js
├── tsconfig.json             # renderer + preload
├── tsconfig.node.json        # main + build scripts
├── resources/icon.ico        # window icon (regenerated by `pnpm icon`)
├── resources/appx/           # Store tiles (regenerated by `pnpm store-assets`)
├── resources/appx-manifest.xml # MSIX manifest template for the Store build
├── scripts/generate-icon.js
├── scripts/generate-store-assets.js
├── steam_api64.dll           # Steamworks runtime (must ship with app)
├── steam_appid.txt           # contains "903950"
└── src/
    ├── main/                 # Node (privileged)
    ├── preload/              # contextBridge surface
    ├── renderer/             # React UI
    └── shared/               # TypeScript types crossing the IPC boundary
```

See [Architecture](./architecture.md) for the full breakdown.
