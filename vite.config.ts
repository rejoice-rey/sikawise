import fs from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/** Builds the hero <picture> (art-directed crops: phone, tablet, desktop; AVIF, WebP, JPEG) from public/img/hero/manifest.json. */
function heroPicture(): Plugin {
  const MQ = { desktop: '(min-width: 1000px)', tablet: '(min-width: 700px)' } as const
  const SIZES = { mobile: '100vw', tablet: '100vw', desktop: '58vw' } as const
  return {
    name: 'hero-picture',
    transformIndexHtml(html) {
      if (!html.includes('<!--HERO_PICTURE-->')) return html
      const m = JSON.parse(fs.readFileSync(resolve(__dirname, 'public/img/hero/manifest.json'), 'utf8'))
      const set = (name: string, ext: string) => (m.crops[name].widths as number[]).map((w) => `/img/hero/${m.version}/${name}-${w}.${ext} ${w}w`).join(', ')
      const src = (name: 'desktop' | 'tablet' | 'mobile') => ['avif', 'webp', 'jpg'].map((ext) => {
        const type = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`
        const media = name === 'mobile' ? '' : ` media="${MQ[name]}"`
        return `<source${media} type="${type}" srcset="${set(name, ext)}" sizes="${SIZES[name]}" />`
      })
      const mob = m.crops.mobile, widest = mob.widths[mob.widths.length - 1]
      const picture = `<picture>
            ${[...src('desktop'), ...src('tablet'), ...src('mobile').slice(0, 2)].join('\n            ')}
            <img src="/img/hero/${m.version}/mobile-${mob.widths[1]}.jpg" onerror="this.onerror=null;this.closest('picture').querySelectorAll('source').forEach(function(s){s.remove()})" srcset="${set('mobile', 'jpg')}" sizes="100vw" width="${widest}" height="${Math.round((widest * mob.ratio[1]) / mob.ratio[0])}" fetchpriority="high" decoding="async" alt="${m.alt}" />
          </picture>`
      const pre = (name: string, media: string) => `<link rel="preload" as="image" type="image/avif" media="${media}" imagesrcset="${set(name, 'avif')}" imagesizes="${SIZES[name as keyof typeof SIZES]}" />`
      const preload = [pre('mobile', '(max-width: 699.98px)'), pre('tablet', '(min-width: 700px) and (max-width: 999.98px)'), pre('desktop', '(min-width: 1000px)')].join('\n    ')
      const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
      const credit = m.credit && m.showCredit !== false
        ? `<p class="credit">${esc(m.credit)} <a href="${m.sourceUrl}" rel="noopener">Source page</a> · <a href="${m.licenseUrl}" rel="license noopener">${esc(m.licenseName)}</a>. ${esc(m.cropNote)}</p>` + (m.notEndorsement ? `<p class="credit">${esc(m.notEndorsement)}</p>` : '')
        : ''
      const dm = m.crops.detail
      const story = dm ? `<picture>${['avif', 'webp', 'jpg'].map((ext) => `<source type="${ext === 'jpg' ? 'image/jpeg' : 'image/' + ext}" srcset="${set('detail', ext)}" sizes="(min-width: 1200px) 1152px, 100vw" />`).join('')}<img src="/img/hero/${m.version}/detail-900.jpg" width="${dm.ratio[0]}" height="${dm.ratio[1]}" loading="lazy" decoding="async" onerror="this.onerror=null;this.closest('picture').querySelectorAll('source').forEach(function(s){s.remove()})" alt="A heap of colourful clothes folded on a market stall in Accra, Ghana." /></picture>` : ''
      const footCredit = m.credit && m.showCredit !== false ? `<p class="photo-note">Photographs: ${esc(m.credit)} <a href="${m.sourceUrl}" rel="noopener">Source page</a> · <a href="${m.licenseUrl}" rel="license noopener">${esc(m.licenseName)}</a>. ${esc(m.cropNote)}</p>` : ''
      const caption = m.caption ? `<figcaption class="photo-credit"><p class="cap">${esc(m.caption)}</p>${credit}</figcaption>` : ''
      return html.replace('<!--HERO_PICTURE-->', picture).replace('<!--HERO_PRELOAD-->', preload).replace('<!--HERO_CAPTION-->', caption).replace('<!--STORY_PICTURE-->', story).replace('<!--PHOTO_CREDIT-->', footCredit)
    },
  }
}


/** Carousel and offline photographs from people.config.json. Cleared photos ship; the staged one is emitted only when STAGE_PREVIEW=1. */
function peoplePhotos(): Plugin {
  const STAGE = process.env.STAGE_PREVIEW === '1'
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  const load = (f: string) => JSON.parse(fs.readFileSync(resolve(__dirname, f), 'utf8'))
  const all = () => {
    const c = load('public/img/people/manifest.json'), st = load('staged/build/manifest.json')
    if (STAGE) delete c.photos.provision // the review build shows the staged photo in that slot; the production build shows the openly licensed one
    return { notEndorsement: c.notEndorsement as string, photos: { ...c.photos, ...(STAGE ? Object.fromEntries(Object.entries(st.photos).map(([k, v]) => [k, { ...(v as object), staged: true }])) : {}) } as Record<string, any> }
  }
  const dir = (ph: any) => (ph.staged ? '/img/staged' : '/img/people')
  const set = (ph: any, ext: string) => (ph.widths as number[]).filter((w) => w <= ph.width).map((w) => `${dir(ph)}/${ph.slug}-${ph.hash}-${w}.${ext} ${w}w`).join(', ')
  const picture = (ph: any, sizes: string, lazy: boolean) => {
    const mid = (ph.widths as number[])[Math.min(1, ph.widths.length - 1)]
    return `<picture>${['avif', 'webp', 'jpg'].map((e) => `<source type="image/${e === 'jpg' ? 'jpeg' : e}" srcset="${set(ph, e)}" sizes="${sizes}" />`).join('')}<img src="${dir(ph)}/${ph.slug}-${ph.hash}-${mid}.jpg" width="${ph.width > 2000 ? 2000 : ph.width}" height="${Math.round((ph.width > 2000 ? 2000 : ph.width) / ph.ratio)}" ${lazy ? 'loading="lazy" ' : ''}decoding="async" alt="${esc(ph.alt)}" /></picture>`
  }
  const credit = (ph: any) => `<span class="credit">${esc(ph.credit)} ${ph.sourceUrl ? `<a href="${ph.sourceUrl}" rel="noopener">Source page</a>` : ''}${ph.licenseUrl ? ` · <a href="${ph.licenseUrl}" rel="license noopener">${esc(ph.licenseName)}</a>` : ph.licenseName ? ` · ${esc(ph.licenseName)}` : ''}.</span>`
  return {
    name: 'people-photos',
    transformIndexHtml(html) {
      const { photos, notEndorsement } = all()
      const h = html.replace(/<!--STAGED_START-->([\s\S]*?)<!--STAGED_END-->/g, (_m, inner) => (STAGE ? inner : ''))
        .replace(/<!--FALLBACK_START-->([\s\S]*?)<!--FALLBACK_END-->/g, (_m, inner) => (STAGE ? '' : inner))
        .replace(/<!--PIC:(\w+):([^>]+?)-->/g, (_m, slug, sizes) => picture(photos[slug], sizes, true))
        .replace(/<!--CAP:(\w+)-->/g, (_m, slug) => `<span class="cap">${esc(photos[slug].caption)}</span>${credit(photos[slug])}`)
        .replace('<!--NOT_ENDORSED-->', esc(notEndorsement))
      if (!h.includes('<!--CREDITS_LIST-->')) return h
      const hero = load('public/img/hero/manifest.json')
      const entry = (title: string, ph: any, note: string) => `<li><h2>${esc(title)}</h2><p>${esc(ph.credit)}</p><p>${esc(note)}</p><p class="links">${ph.sourceUrl ? `<a href="${ph.sourceUrl}" rel="noopener">Source page</a>` : ''}${ph.licenseUrl ? `<a href="${ph.licenseUrl}" rel="license noopener">${esc(ph.licenseName)}</a>` : ''}</p></li>`
      const items = [entry('Homepage photo: four clothing traders at a market in Accra, Ghana', hero, hero.cropNote.split('. ')[0].replace(/\.$/, '') + '.')]
      for (const ph of Object.values(photos) as any[]) {
        const title = ph.slug === 'vida' ? 'Market stalls: a tomato trader at Makola Market, Accra, Ghana' : ph.slug === 'veronica' ? 'Beauty retailers: a cosmetics trader at Kwame Nkrumah Circle Market, Accra, Ghana' : ph.slug === 'kenya' ? 'Keep recording: a market scene in Kenya' : ph.slug === 'provision' ? 'Provision shops: a shopkeeper at her provision store in Ghana' : 'Provision shops: a shop owner in her shop'
        items.push(entry(title, ph, ph.cropNote + (ph.staged ? ' Preview only: not cleared for release.' : '')))
      }
      return h.replace('<!--CREDITS_LIST-->', items.join(''))
    },
    generateBundle() {
      if (!STAGE) return
      const d = resolve(__dirname, 'staged/build')
      for (const f of fs.readdirSync(d).filter((x) => !x.endsWith('.json'))) this.emitFile({ type: 'asset', fileName: `img/staged/${f}`, source: fs.readFileSync(resolve(d, f)) })
    },
  }
}

// Two pages: "/" is the public landing page (plain HTML and CSS), "/app/" is the ledger.
export default defineConfig({
  base: '/',
  build: {
    rollupOptions: { input: { landing: resolve(__dirname, 'index.html'), app: resolve(__dirname, 'app/index.html'), credits: resolve(__dirname, 'image-credits/index.html') } },
  },
  plugins: [
    react(),
    heroPicture(),
    peoplePhotos(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        globIgnores: ['img/hero/**', 'og.jpg', 'og.png'], // the hero photographs are cached when first seen, never downloaded in bulk on a weak connection; the small phone image is kept for offline
        runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.startsWith('/img/'), handler: 'CacheFirst', options: { cacheName: 'sikawise-images', expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 90 } } }],
        navigateFallback: undefined, // each page is precached under its own URL ("/" and "/app/")
        importScripts: ['sw-extra.js'],
        cleanupOutdatedCaches: true,
      },
      manifest: {
        id: '/', // keeps the identity of apps people already installed
        name: 'SikaWise',
        short_name: 'SikaWise',
        description: 'Simple money tracker for market traders',
        theme_color: '#0b5d34',
        background_color: '#f7f6f2',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/app/', // the home-screen icon opens the ledger, not the landing page
        scope: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
})
