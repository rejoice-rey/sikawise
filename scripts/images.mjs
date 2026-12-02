// Builds the responsive hero image set from ONE source photo.
//   source-images/hero.jpg            the photograph (any size; 3600x2400 or larger is ideal)
//   source-images/hero-mobile.jpg     optional: a separate portrait photo used only for phones
// With no source photo present it builds a clearly labelled PLACEHOLDER so the layout can be reviewed.
// Settings (focal points, widths, caption) are in images.config.json.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import sharp from 'sharp'

const root = path.resolve(import.meta.dirname, '..')
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'images.config.json'), 'utf8'))
const SRC = path.join(root, 'source-images'), HERO = path.join(root, 'public/img/hero')
const find = (name) => ['jpg', 'jpeg', 'png', 'webp', 'avif'].map((e) => path.join(SRC, `${name}.${e}`)).find((p) => fs.existsSync(p))

async function placeholder() {
  const W = 3600, H = 2400
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9ddc9"/><stop offset="1" stop-color="#cdb89a"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <rect x="0" y="1650" width="${W}" height="750" fill="#b99f7c"/>
  <rect x="300" y="520" width="3000" height="26" fill="#6b5a45"/>
  <g fill="#a99275"><rect x="380" y="560" width="260" height="620" rx="30"/><rect x="700" y="560" width="240" height="700" rx="30"/><rect x="2700" y="560" width="280" height="640" rx="30"/><rect x="3010" y="560" width="230" height="700" rx="30"/></g>
  <rect x="200" y="1500" width="3200" height="150" fill="#8a7357"/>
  <g fill="#9c8466"><rect x="260" y="1330" width="420" height="170" rx="20"/><rect x="2850" y="1360" width="380" height="140" rx="20"/></g>
  <!-- subject zones: trader, raised shirt, customer -->
  <g fill="#7a6650" opacity=".85"><ellipse cx="1500" cy="1080" rx="360" ry="560"/><circle cx="1500" cy="560" r="170"/></g>
  <rect x="1800" y="420" width="420" height="520" rx="40" fill="#c8553f" opacity=".85" transform="rotate(8 2010 680)"/>
  <g fill="#695641" opacity=".85"><ellipse cx="2650" cy="1180" rx="300" ry="520"/><circle cx="2650" cy="700" r="150"/></g>
  <g font-family="Helvetica, Arial, sans-serif" font-weight="700" fill="#2a1f14">
    <text x="${W / 2}" y="360" font-size="100" text-anchor="middle">PLACEHOLDER IMAGE</text>
    <text x="${W / 2}" y="2090" font-size="62" text-anchor="middle" font-weight="500">Trader holding up a shirt for a customer</text>
    <text x="${W / 2}" y="2180" font-size="52" text-anchor="middle" font-weight="400">Replace with the approved photo. See source-images/README.md</text>
    <text x="1500" y="1760" font-size="64" text-anchor="middle" font-weight="500" fill="#fff4e3">trader</text>
    <text x="2010" y="1000" font-size="56" text-anchor="middle" font-weight="500" fill="#fff4e3">shirt held up</text>
    <text x="2650" y="1760" font-size="64" text-anchor="middle" font-weight="500" fill="#fff4e3">customer</text>
  </g></svg>`
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer()
}

const heroPath = find('hero'), mobilePath = find('hero-mobile')
const placeholderMode = !heroPath
const heroBuf = placeholderMode ? await placeholder() : fs.readFileSync(heroPath)
const mobileBuf = mobilePath ? fs.readFileSync(mobilePath) : null
// Files live in a folder named after a hash of the photo and its crop settings: a browser or service worker can never serve an old image under a new image's name.
const version = crypto.createHash('sha1').update(heroBuf).update(mobileBuf ?? '').update(JSON.stringify(cfg.crops)).digest('hex').slice(0, 10)
const OUT = path.join(HERO, version)
fs.rmSync(HERO, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true })

const manifest = {
  version, placeholder: placeholderMode, generated: !!cfg.isGenerated, showCredit: cfg.showCredit !== false, licenseConfirmed: placeholderMode ? false : cfg.isGenerated ? true : !!cfg.licenseConfirmed, alt: cfg.alt, crops: {},
  caption: placeholderMode ? cfg.captionWhenPlaceholder : cfg.isGenerated ? cfg.captionWhenGenerated : cfg.caption,
  credit: placeholderMode || cfg.isGenerated ? '' : cfg.credit, sourceUrl: cfg.isGenerated ? '' : cfg.sourceUrl, licenseName: cfg.licenseName, licenseUrl: cfg.licenseUrl, cropNote: cfg.cropNote, notEndorsement: cfg.isGenerated ? '' : cfg.notEndorsement,
}
for (const [name, c] of Object.entries(cfg.crops)) {
  const buf = name === 'mobile' && mobileBuf ? mobileBuf : heroBuf
  const meta = await sharp(buf).rotate().metadata()
  const W = meta.width, H = meta.height
  let left, top, cw, ch
  if (c.region) { // explicit region of the photo, as fractions: [x0, y0, x1, y1]
    left = Math.round(c.region[0] * W); top = Math.round(c.region[1] * H); cw = Math.round((c.region[2] - c.region[0]) * W); ch = Math.round((c.region[3] - c.region[1]) * H)
  } else {
    const r = c.ratio[0] / c.ratio[1]
    cw = W; ch = Math.round(W / r)
    if (ch > H) { ch = H; cw = Math.round(H * r) }
    left = Math.max(0, Math.min(W - cw, Math.round(c.focal[0] * W - cw / 2)))
    top = Math.max(0, Math.min(H - ch, Math.round(c.focal[1] * H - ch / 2)))
  }
  const cropped = await sharp(buf).rotate().extract({ left, top, width: cw, height: ch }).toBuffer()
  manifest.crops[name] = { ratio: c.ratio, widths: c.widths, height: (w) => 0 }
  const files = {}
  for (const w of c.widths) {
    const base = sharp(cropped).resize({ width: Math.min(w, cw), withoutEnlargement: true })
    await base.clone().avif({ quality: 52, effort: 4 }).toFile(path.join(OUT, `${name}-${w}.avif`))
    await base.clone().webp({ quality: 74 }).toFile(path.join(OUT, `${name}-${w}.webp`))
    await base.clone().jpeg({ quality: 76, mozjpeg: true }).toFile(path.join(OUT, `${name}-${w}.jpg`))
    files[w] = true
  }
  manifest.crops[name] = { ratio: c.region ? [cw, ch] : c.ratio, widths: c.widths }
}
fs.writeFileSync(path.join(HERO, 'manifest.json'), JSON.stringify(manifest, null, 2))
const sizes = fs.readdirSync(OUT).map((f) => [f, fs.statSync(path.join(OUT, f)).size])
console.log(placeholderMode ? 'Built PLACEHOLDER hero set (no source-images/hero.* found).' : `Built hero set from ${path.basename(heroPath)}${mobilePath ? ' + ' + path.basename(mobilePath) : ''}.`)
for (const [f, s] of sizes) console.log(`  ${f.padEnd(24)} ${(s / 1024).toFixed(0).padStart(5)} KB`)

// Social-share image (1200x630): the photograph full-bleed, with a slim ivory bar carrying the name and headline.
if (!placeholderMode) {
  const W = 1200, H = 630, BAR = 118
  const meta = await sharp(heroBuf).rotate().metadata()
  const ch = Math.round(meta.width * H / W), top = Math.max(0, Math.min(meta.height - ch, Math.round(0.47 * meta.height - ch / 2)))
  const photo = await sharp(heroBuf).rotate().extract({ left: 0, top, width: meta.width, height: Math.min(ch, meta.height) }).resize(W, H).toBuffer()
  const bar = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${BAR}"><rect width="${W}" height="${BAR}" fill="#fbf5ea"/>
    <circle cx="68" cy="${BAR / 2}" r="26" fill="#ff5b45"/><text x="68" y="${BAR / 2 + 10}" font-family="Helvetica, Arial, sans-serif" font-size="30" font-weight="800" text-anchor="middle" fill="#1a1411">&#8373;</text>
    <text x="112" y="${BAR / 2 + 11}" font-family="Helvetica, Arial, sans-serif" font-size="34" font-weight="800" fill="#1a1411">SikaWise</text>
    <text x="1152" y="${BAR / 2 + 11}" font-family="Helvetica, Arial, sans-serif" font-size="30" font-weight="700" text-anchor="end" fill="#1a1411">Keep track of sales. Get ready for your next bale.</text></svg>`
  await sharp(photo).composite([{ input: Buffer.from(bar), left: 0, top: H - BAR }]).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(root, 'public/og.jpg'))
  console.log('  wrote public/og.jpg (social share image)')
}
