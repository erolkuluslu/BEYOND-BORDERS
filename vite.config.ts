import { localCheck } from './scripts/local-check'
import { playlistSchema } from './shared/playlists'
import { defineConfig } from 'vite'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import tailwind from '@tailwindcss/postcss'

// Ship local typefaces and the dependency-free StPageFlip browser bundle.
// The reader can also run from a downloaded archive without a web server.
const bundle = existsSync('node_modules/page-flip/package.json')
  ? createRequire(import.meta.url).resolve('page-flip')
  : undefined
const fonts = ['caveat', 'cormorant-garamond'].flatMap((name) =>
  ['latin', 'latin-ext'].map((subset) => name + '/files/' + name + '-' + subset + '-500-normal.woff2'),
)
export default defineConfig({
  base: './',
  css: { postcss: { plugins: [tailwind()] } },
  build: { modulePreload: false },
  plugins: [
    localCheck,
    {
      name: 'book-assets',
      transformIndexHtml(html) {
        if (!bundle && process.env.CI) throw Error('Missing page-flip browser bundle')
        const library = bundle ? '<script>' + readFileSync(bundle, 'utf8') + '</script>' : ''
        const styles = fonts
          .map((font) => {
            const file = 'node_modules/@fontsource/' + font
            if (!existsSync(file)) return ''
            const name = font.startsWith('caveat') ? 'Caveat' : 'Cormorant'
            const range = font.includes('latin-ext') ? 'unicode-range:U+0100-024F,U+1E00-1EFF;' : ''
            return (
              '@font-face{font-family:' +
              name +
              ';font-weight:500;' +
              range +
              'font-display:swap;src:url(data:font/woff2;base64,' +
              readFileSync(file, 'base64') +
              ')}'
            )
          })
          .join('')
        if (!library || !styles)
          console.warn(
            'Using built-in book or system font fallback. Run npm install to include all assets.',
          )
        const playlists = playlistSchema.parse(JSON.parse(readFileSync('public/playlists.json', 'utf8')))
        const data = readFileSync('public/memories.json', 'utf8') + ',' + JSON.stringify(playlists)
        return html
          .replace(
            '</head>',
            () =>
              '<style>' +
              styles +
              '</style>' +
              library +
              '<script type="application/json" id="collection">[' +
              data.replaceAll('<', '\\u003c') +
              ']</script></head>',
          )
          .replace('<script type="module" crossorigin src=', '<script defer src=')
          .replace('rel="stylesheet" crossorigin', 'rel="stylesheet"')
      },
    },
  ],
})
