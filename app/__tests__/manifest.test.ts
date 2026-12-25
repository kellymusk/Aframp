import fs from 'node:fs'
import path from 'node:path'
import manifest from '../manifest'

describe('web app manifest', () => {
  it('describes an installable standalone app', () => {
    const result = manifest()
    expect(result).toMatchObject({ name: 'Aframp', start_url: '/', display: 'standalone' })
  })

  it('only references icons that exist in public/', () => {
    for (const icon of manifest().icons ?? []) {
      expect(fs.existsSync(path.join(process.cwd(), 'public', icon.src))).toBe(true)
    }
  })

  it('includes 192 and 512 PNG icons alongside the SVG, with a maskable 512', () => {
    const icons = manifest().icons ?? []

    expect(icons).toContainEqual(
      expect.objectContaining({ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' })
    )
    expect(icons).toContainEqual(
      expect.objectContaining({
        src: '/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      })
    )
    expect(icons).toContainEqual(
      expect.objectContaining({
        src: '/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      })
    )
  })
})
