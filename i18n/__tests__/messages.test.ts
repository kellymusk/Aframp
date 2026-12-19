import en from '@/messages/en.json'
import fr from '@/messages/fr.json'

type Messages = { [key: string]: string | Messages }

function flatten(messages: Messages, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') result[path] = value
    else Object.assign(result, flatten(value, path))
  }
  return result
}

describe('translation messages', () => {
  const enFlat = flatten(en as Messages)
  const frFlat = flatten(fr as Messages)

  it('has the same keys in English and French', () => {
    expect(Object.keys(frFlat).sort()).toEqual(Object.keys(enFlat).sort())
  })

  it('has no empty values', () => {
    for (const value of [...Object.values(enFlat), ...Object.values(frFlat)]) {
      expect(value.trim()).not.toBe('')
    }
  })

  it('actually translates the French copy', () => {
    expect(frFlat['nav.wallet']).toBe('Portefeuille')
    expect(frFlat['wallet.title']).toBe('Portefeuille')
    expect(frFlat['common.signOut']).toBe('Se déconnecter')
  })
})
