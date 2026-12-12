import { test } from 'node:test'
import { deepStrictEqual as equal } from 'node:assert/strict'
import clia from '../index.js'

const cli = (text, alias) => text ? clia(text.split(' '), alias) : clia()

test("alias does not add args or opt if they are not set", () => {
    equal(cli('-f banana apple --ananas dog cat', ['a', 'bark', 'york']), {
        arg: { ananas: 'dog', f: 'banana' },
        args: { f: ['banana', 'apple'], ananas: ['dog', 'cat'] },
        opt: { f: true, ananas: true },
        plain: []
    })
})

test("alias sets arg and args values", () => {
    equal(cli('-f banana apple --animals dog cat', ['fruit', 'animals']), {
        arg: { fruit: 'banana', animals: 'dog', a: 'dog', f: 'banana' },
        args: {
            f: ['banana', 'apple'],
            animals: ['dog', 'cat'], a: ['dog', 'cat'],
            fruit: ['banana', 'apple']
        },
        opt: { f: true, animals: true, a: true, fruit: true },
        plain: []
    })
})

test("alias only sets arg for key-values, not opt", () => {
    equal(cli('--f=*.t3.js -d proj/tests proj/lib', ['filter']), {
        arg: { filter: '*.t3.js', f: '*.t3.js', d: 'proj/tests' },
        args: { f: ['*.t3.js'], filter: ['*.t3.js'], d: ['proj/tests', 'proj/lib'] },
        opt: { d: true },
        plain: []
    })
})

test('conflicting initials remain independent alongside valid aliases', () => {
    equal(cli('-a one --apple two --anker three -b four', ['apple', 'anker', 'banana']), {
        arg: { a: 'one', apple: 'two', anker: 'three', b: 'four', banana: 'four' },
        args: { a: ['one'], apple: ['two'], anker: ['three'], b: ['four'], banana: ['four'] },
        opt: { a: true, apple: true, anker: true, b: true, banana: true },
        plain: [],
        errors: ['Conflicting aliases for -a']
    })
})

test('merges both spellings and assignment values in input order', () => {
    equal(clia(['--output', 'json', '-o', 'yaml', '--output=', '--o=toml'], ['o', ' output ', 'output']), {
        arg: { o: 'json', output: 'json' },
        args: { o: ['json', 'yaml', '', 'toml'], output: ['json', 'yaml', '', 'toml'] },
        opt: { o: true, output: true },
        plain: []
    })
    equal(cli('--output= -ab', ['output']), {
        arg: { o: '', output: '' },
        args: { o: [''], output: [''] },
        opt: { a: true, b: true },
        plain: []
    })
})
