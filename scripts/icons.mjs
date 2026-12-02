import sharp from 'sharp'
import { readFileSync } from 'node:fs'
const svg = readFileSync('public/icon.svg')
await sharp(svg).resize(192, 192).png().toFile('public/icon-192.png')
await sharp(svg).resize(512, 512).png().toFile('public/icon-512.png')
// maskable: full-bleed background with content in the safe zone
const m = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0b5d34"/><circle cx="256" cy="256" r="120" fill="#f2b705"/><text x="256" y="304" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="150" text-anchor="middle" fill="#0b5d34">GH₵</text></svg>`
await sharp(Buffer.from(m)).resize(512, 512).png().toFile('public/icon-maskable-512.png')
