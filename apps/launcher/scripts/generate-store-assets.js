// Renders src/renderer/assets/drift_launcher.svg into the PNG tile set that
// the Microsoft Store (MSIX/appx) package needs, at resources/appx/.
// electron-builder's appx target picks every file in that folder up as a
// package asset and lets Windows choose the right scale/targetsize variant
// via the generated resources.pri.
//
// The SVG is a rounded dark square, so every tile gets the icon centred on a
// transparent canvas; the manifest's BackgroundColor fills the rest.
//
// Run via: pnpm --filter launcher store-assets

const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const SVG = path.join(__dirname, '..', 'src', 'renderer', 'assets', 'drift_launcher.svg')
const OUT = path.join(__dirname, '..', 'resources', 'appx')

// Store tile scale factors. 100 is the base size in the file name.
const SCALES = [100, 125, 150, 200, 400]

// Square44x44Logo also needs "target size" variants — these are the icons
// used in the taskbar, Start list, and file associations. The unplated
// variants are drawn without a plate behind them, which is what we want for
// an icon that already carries its own background.
const TARGET_SIZES = [16, 20, 24, 30, 32, 36, 40, 44, 48, 60, 64, 72, 80, 96, 256]

// [name, base width, base height, icon fraction of the shorter side]
const TILES = [
  ['StoreLogo', 50, 50, 1],
  ['Square44x44Logo', 44, 44, 1],
  ['Square71x71Logo', 71, 71, 0.66],
  ['Square150x150Logo', 150, 150, 0.6],
  ['Square310x310Logo', 310, 310, 0.6],
  ['Wide310x150Logo', 310, 150, 0.6],
]

async function renderIcon(svg, size) {
  return sharp(svg, { density: Math.max(72, size * 2) })
    .resize(size, size)
    .png()
    .toBuffer()
}

async function writeTile(svg, file, width, height, fraction) {
  const iconSize = Math.round(Math.min(width, height) * fraction)
  const icon = await renderIcon(svg, iconSize)
  await sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: icon, gravity: 'centre' }])
    .png()
    .toFile(file)
}

async function main() {
  const svg = fs.readFileSync(SVG)
  fs.mkdirSync(OUT, { recursive: true })
  let count = 0

  for (const [name, w, h, fraction] of TILES) {
    for (const scale of SCALES) {
      const width = Math.round((w * scale) / 100)
      const height = Math.round((h * scale) / 100)
      const suffix = scale === 100 ? '' : `.scale-${scale}`
      await writeTile(svg, path.join(OUT, `${name}${suffix}.png`), width, height, fraction)
      count++
    }
  }

  for (const size of TARGET_SIZES) {
    const icon = await renderIcon(svg, size)
    fs.writeFileSync(path.join(OUT, `Square44x44Logo.targetsize-${size}.png`), icon)
    fs.writeFileSync(path.join(OUT, `Square44x44Logo.targetsize-${size}_altform-unplated.png`), icon)
    count += 2
  }

  console.log(`Wrote ${count} tiles to ${OUT}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
