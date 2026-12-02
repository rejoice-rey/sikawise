// Refuses to deploy while the hero is still the placeholder, so an unfinished page can never go live by accident.
import fs from 'node:fs'
import path from 'node:path'
const m = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../public/img/hero/manifest.json'), 'utf8'))
if (m.placeholder) {
  console.error('\nNot deploying: the hero image is still the placeholder.\nAdd the approved photo as source-images/hero.jpg, run "npm run images", then deploy again. See source-images/README.md.\n')
  process.exit(1)
}
if (!m.licenseConfirmed) {
  console.error('\nNot deploying: the hero photograph is licensed CC BY-NC 4.0 (non-commercial use only) and the use has not been confirmed.\nConfirm that SikaWise is a non-commercial use (or get permission from Images of Empowerment), then set "licenseConfirmed": true in images.config.json, run "npm run images", and deploy again.\n')
  process.exit(1)
}
// Credit lives on the Image credits page (the Images of Empowerment licensing page allows credits "together with other similar credits and attributions" in one place).
const credits = path.resolve(import.meta.dirname, '../dist/image-credits/index.html')
const people = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../public/img/people/manifest.json'), 'utf8')).photos
if (!fs.existsSync(credits)) { console.error('\nNot deploying: dist/image-credits/index.html is missing.\n'); process.exit(1) }
const cp = fs.readFileSync(credits, 'utf8')
const needed = [[m.sourceUrl, m.licenseUrl, m.credit], ...Object.values(people).map((p) => [p.sourceUrl, p.licenseUrl, p.credit])]
const missing = needed.filter(([src, lic, credit]) => !cp.includes(src) || !cp.includes(lic) || !cp.includes(credit.replace(/&/g, '&amp;')))
if (missing.length) { console.error('\nNot deploying: the Image credits page is missing a source, licence or credit line for:\n  ' + missing.map((x) => x[0]).join('\n  ') + '\n'); process.exit(1) }
// Only cleared photographs may ship: no staged files, and no mention of a staged photo, in dist/.
const dist = path.resolve(import.meta.dirname, '../dist')
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
const staged = walk(dist).filter((f) => /[\\/]staged[\\/]|sophia/i.test(path.relative(dist, f)) || (/\.(html|json|js|css)$/.test(f) && /sophia|img\/staged/i.test(fs.readFileSync(f, 'utf8'))))
if (staged.length || process.env.STAGE_PREVIEW === '1') {
  console.error('\nNot deploying: dist/ contains staged (not yet cleared) photographs or was built with STAGE_PREVIEW=1:\n  ' + staged.map((f) => path.relative(dist, f)).join('\n  ') + '\nRun a normal "npm run build" without STAGE_PREVIEW.\n')
  process.exit(1)
}
console.log('Hero image is real, its licence is confirmed and every photo is credited on the Image credits page: ok to deploy.')
