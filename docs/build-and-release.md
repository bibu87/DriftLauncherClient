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

`apps/launcher/resources/appx-manifest.xml` replaces electron-builder's stock template. It differs in two ways:

- **File-system and registry write virtualisation are disabled.** By default a packaged full-trust app has its `%APPDATA%` / `HKCU` writes redirected into the package's `LocalCache`. The launcher writes to `%APPDATA%`, `%LOCALAPPDATA%\Mist` (game logs) and the Steam library, and with EAC off it spawns the game exe directly — those writes must hit the real locations. Windows only allows this together with the restricted capability `unvirtualizedResources` (`build.appx.capabilities`). Partner Center asks for a justification for restricted capabilities on the **Packages** page; use something like:

  > DriftLauncher is a companion launcher for the Steam game Last Oasis. It copies Workshop mod folders into the game's install directory and reads/writes files under %LOCALAPPDATA%\Mist that the game process itself (running outside the package) also writes. With virtualisation enabled those files would be redirected into the package's LocalCache and become invisible to the game.

  If certification pushes back on the capability, the fallback is to remove `unvirtualizedResources` from `capabilities` and the two `desktop6:*WriteVirtualization` elements from the manifest. The launcher still works — reads are merged from both locations — but its own preferences and sessions then live under `%LOCALAPPDATA%\Packages\<PackageFamilyName>\LocalCache\Roaming\launcher` instead of `%APPDATA%\launcher`.
- **A dependency on `Microsoft.VCLibs.140.00.UWPDesktop`.** This framework package provides the MSVC runtime that the `steamworks.js` native module needs. The Store installs it automatically, so the `vc_redist` troubleshooting step does not apply to Store installs.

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
4. Fill in the listing: description and screenshots, the privacy policy URL (<https://github.com/bibu87/DriftLauncherClient/blob/main/docs/privacy-policy.md>), age rating questionnaire, restricted-capability justifications, pricing (free) and markets. In **Notes for certification**, explain that the app needs a running Steam client with Last Oasis installed and otherwise shows a "Steam not available" screen by design.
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
