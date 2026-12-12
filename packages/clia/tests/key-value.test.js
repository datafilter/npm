import { test } from 'node:test'
import { deepStrictEqual as equal } from 'node:assert/strict'
import clia from '../index.js'

const cli = (text) => text ? clia(text.split(' ')) : clia(text)

test("key-value sets argument string", () => {
    equal(cli('--opt=some'), {
        arg: { opt: 'some' },
        args: { opt: ['some'] },
        opt: {},
        plain: []
    })
})

test("key-value does not set opt", () => {
    equal(cli('--rock=quartz'), {
        arg: { rock: 'quartz' },
        args: { rock: ['quartz'] },
        opt: {},
        plain: []
    })
})

test("key-value is saved regardles of same name option", () => {
    equal(cli('--rover=some --rover'), {
        arg: { rover: 'some' },
        args: { rover: ['some'] },
        opt: { rover: true },
        plain: []
    })
    equal(cli('--rover --rover=mars'), {
        arg: { rover: 'mars' },
        args: { rover: ['mars'] },
        opt: { rover: true },
        plain: []
    })
})

test("key-value saves all key values in args", () => {
    equal(cli('--shape=square --shape=triangle'), {
        arg: { shape: 'square' },
        args: { shape: ['square', 'triangle'] },
        opt: {},
        plain: []
    })
})

test('missing assignment keys are reported without changing the tag', () => {
    equal(cli('-a one --=value --= two'), {
        arg: { a: 'one' },
        args: { a: ['one', 'two'] },
        opt: { a: true },
        plain: [],
        errors: ['Missing assignment key: --=value', 'Missing assignment key: --=']
    })
})

test('inline assignments preserve empty and multiline values', () => {
    equal(clia(['--opt=', '--opt=  first\nsecond=third ']), {
        arg: { opt: '' },
        args: { opt: ['', '  first\nsecond=third '] },
        opt: {},
        plain: []
    })
})

test("multiple = key-value splits on first = and saves all remaining characers", () => {
    equal(cli('--multi=equals=split=value'), {
        arg: { multi: 'equals=split=value' },
        args: { multi: ['equals=split=value'] },
        opt: {},
        plain: []
    })
})
