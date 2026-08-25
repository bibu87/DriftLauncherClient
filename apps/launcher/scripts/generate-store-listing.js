// Produces the images the Microsoft Store *listing* needs (as opposed to the
// tiles inside the package, see generate-store-assets.js):
//
//   - docs/screenshots/*.png upscaled to 1366x854 — Partner Center rejects
//     desktop screenshots narrower than 1366 px, and the launcher's default
//     window is 1280x800.
//   - a 300x300 Store logo rendered from the SVG icon.
//
// Output: apps/launcher/dist/store-listing/ (gitignored). Upload order:
// realms, realm map, mods, news, settings, changelog.
//
// Run via: pnpm --filter launcher store-listing

const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const ROOT = path.join(__dirname, '..', '..', '..')
const SCREENSHOTS = path.join(ROOT, 'docs', 'screenshots')
const SVG = path.join(__dirname, '..', 'src', 'renderer', 'assets', 'drift_launcher.svg')
const OUT = path.join(__dirname, '..', 'dist', 'store-listing')

// Upload order in the Store listing.
const ORDER = [
  'realms-favourites',
  'realm-map-walker-sidebar',
  'mods',
  'news',
  'settings',
  'changelog',
]

async function main() {
  fs.mkdirSync(OUT, { recursive: true })

  let i = 1
  for (const name of ORDER) {
    const src = path.join(SCREENSHOTS, `${name}.png`)
    const dst = path.join(OUT, `${String(i).padStart(2, '0')}-${name}.png`)
    await sharp(src).resize(1366, 854, { kernel: 'lanczos3' }).png().toFile(dst)
    console.log(`Wrote ${path.relative(ROOT, dst)}`)
    i++
  }

  const logo = path.join(OUT, 'store-logo-300x300.png')
  await sharp(fs.readFileSync(SVG), { density: 300 }).resize(300, 300).png().toFile(logo)
  console.log(`Wrote ${path.relative(ROOT, logo)}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
