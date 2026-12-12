import { test } from 'node:test'
import { deepStrictEqual as equal } from 'node:assert/strict'
import clia from '../index.js'

const empty = {
    arg: {},
    args: {},
    opt: {},
    plain: []
}

const args_error_message = "One or more args were excluded from parsing. Inputs should be strings."

const args_error_obj = {
    errors: [args_error_message]
}

test('preserves ordinary strings containing special property names', () => {
    equal(clia(['--file', 'prototype.js', '--', '__proto__', 'building a prototype']), {
        arg: { file: 'prototype.js' },
        args: { file: ['prototype.js'] },
        opt: { file: true },
        plain: ['__proto__', 'building a prototype']
    })
})

test('special option keys appear as own properties of ordinary objects', () => {
    for (const key of ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'prototype']) {
        const parsed = clia([`--${key}`, 'tagged', `--${key}=inline`], ['help'])
        equal(parsed, {
            arg: { [key]: 'tagged' },
            args: { [key]: ['tagged', 'inline'] },
            opt: { [key]: true },
            plain: []
        })
    }
})

test("non array input(s) returns errors", () => {
    const input_error_result = {
        ...empty,
        errors: ["Expected input to be array(s). Eg clia(process.argv.slice(2),['alias','names'])"],
    }
    equal(clia('string input fails'), input_error_result)
    equal(clia(123), input_error_result)
    equal(clia({ a: 'bc' }), input_error_result)
})

test("non-string inputs are ignored", () => {
    equal(clia([, , , ,]), {
        ...empty,
        ...args_error_obj
    })
    equal(clia([1, { hello: 'world' }, true]), {
        ...empty,
        ...args_error_obj
    })
    equal(clia([true, '--key=val', 3, , {}, 'a']), clia([, '--key=val', undefined, 'a']))
    const mixed = ['--shape', '   ', , , , 'square', ' ', undefined, '', '', 'triangle', 'circle', '-u', 'n', 'i']
    equal(clia(mixed), {
        arg: { u: 'n', shape: '   ' },
        args: { shape: ['   ', 'square', ' ', '', '', 'triangle', 'circle'], u: ['n', 'i'] },
        opt: { shape: true, u: true },
        plain: [],
        errors: [args_error_message]
    })
})
