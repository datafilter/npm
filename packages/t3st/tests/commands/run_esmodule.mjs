import { hi } from '../../test-data/mjs.mjs'
import { hey } from '../../test-data/mjs.js'

export default async ({ test, equal, jsmodule }) => [
    test('imports an .mjs module', () => equal(hi(), 'world')),
    test('imports a .js ES module', () => equal(hey(), 'sup')),
    await test('loads an ES module relative to the test file', async () => {
        const { hey } = await jsmodule(import.meta.url, '../../test-data/mjs.js')
        equal(hey(), 'sup')
    })
]
