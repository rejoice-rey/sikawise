// Builds responsive AVIF/WebP/JPEG sets for the carousel and offline photos from people.config.json.
//   cleared photos -> public/img/people/   (ship with the site)
//   staged photos  -> staged/build/        (never in public/; only a STAGE_PREVIEW=1 build emits them, into a separate preview folder)
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import sharp from 'sharp'
const root = path.resolve(import.meta.dirname, '..')
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'people.config.json'), 'utf8'))
const PUB = path.join(root, 'public/img/people'), STG = path.join(root, 'staged/build')
for (const d of [PUB, STG]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }) }
const out = { cleared: {}, staged: {} }
for (const p of cfg.photos) {
  const buf = fs.readFileSync(path.join(root, p.source)), meta = await sharp(buf).rotate().metadata()
  const h = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8), dir = p.status === 'cleared' ? PUB : STG
  const base = sharp(buf).rotate()
  for (const w of p.widths) {
    const r = base.clone().resize({ width: Math.min(w, meta.width), withoutEnlargement: true })
    await r.clone().avif({ quality: 50, effort: 4 }).toFile(path.join(dir, `${p.slug}-${h}-${w}.avif`))
    await r.clone().webp({ quality: 72 }).toFile(path.join(dir, `${p.slug}-${h}-${w}.webp`))
    await r.clone().jpeg({ quality: 76, mozjpeg: true }).toFile(path.join(dir, `${p.slug}-${h}-${w}.jpg`))
  }
  const { source, status, ...rest } = p
  out[p.status][p.slug] = { ...rest, hash: h, width: meta.width, height: meta.height, ratio: +(meta.width / meta.height).toFixed(3) }
  console.log(`${p.status.padEnd(7)} ${p.slug.padEnd(9)} ${meta.width}x${meta.height}`)
}
fs.writeFileSync(path.join(PUB, 'manifest.json'), JSON.stringify({ notEndorsement: cfg.notEndorsement, photos: out.cleared }, null, 2))
fs.writeFileSync(path.join(STG, 'manifest.json'), JSON.stringify({ notEndorsement: cfg.notEndorsement, photos: out.staged }, null, 2))
