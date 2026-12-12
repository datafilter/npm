import { test } from 'node:test'
import { deepStrictEqual, doesNotThrow } from 'node:assert/strict'
import clia from '../index.js'

const values = ['one', 'two', 'file.txt', '$', '?', 'a=b', 'é']

test('accepts varied positional strings', () => {
    for (const value of values) doesNotThrow(() => clia([value]))
    deepStrictEqual(clia(values).plain, values)
})

test('accounts for values in order and deduplicates boolean flags', () => {
    const parsed = clia(['run', '-ab', '-b', '-o', ...values, '--key=a=b', '--key=c'])
    deepStrictEqual(parsed, {
        plain: ['run'],
        opt: { a: true, b: true, o: true },
        args: { o: values, key: ['a=b', 'c'] },
        arg: { o: values[0], key: 'a=b' }
    })
})
