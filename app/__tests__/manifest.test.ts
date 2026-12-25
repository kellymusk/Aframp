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

  it('lists 192 and 512 PNG icons, plus a maskable variant, for Android/Lighthouse installability', () => {
    const icons = manifest().icons ?? []

    const png192 = icons.find((icon) => icon.sizes === '192x192' && icon.type === 'image/png')
    expect(png192?.purpose).toBe('any')

    const png512 = icons.find(
      (icon) => icon.sizes === '512x512' && icon.type === 'image/png' && icon.purpose === 'any'
    )
    expect(png512).toBeDefined()

    const maskable = icons.find((icon) => icon.purpose === 'maskable')
    expect(maskable?.type).toBe('image/png')
    expect(maskable?.sizes).toBe('512x512')
  })
})
