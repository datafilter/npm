import { test } from 'node:test'
import { deepStrictEqual as equal } from 'node:assert/strict'
import clia from '../index.js'

const cli = (text) => text ? clia(text.split(' ')) : clia(text)

test("no args return object without values", () => {
    equal(cli(), { arg: {}, args: {}, opt: {}, plain: [] })
})

test("single plain argument(s) set in plain property", () => {
    equal(cli('there'), { arg: {}, args: {}, opt: {}, plain: ['there'] })
    equal(cli('$'), { arg: {}, args: {}, opt: {}, plain: ['$'] })
})

test("multiple plain arguments are set in plain property", () => {
    equal(cli('one two three $four @ ?.'), {
        arg: {}, args: {}, opt: {},
        plain: ['one', 'two', 'three', '$four', '@', '?.']
    })
})

// ---------- ---------- ---------- options
test("short option can start with $", () => {
    equal(cli('-$'), { arg: {}, args: {}, opt: { '$': true }, plain: [] })
    equal(cli('-$ab'), { arg: {}, args: {}, opt: { '$': true, a: true, b: true }, plain: [] })
})

test("long option can start with $", () => {
    equal(cli('--$'), { arg: {}, args: {}, opt: { '$': true }, plain: [] })
    equal(cli('--$a'), { arg: {}, args: {}, opt: { '$a': true }, plain: [] })
})

test("short options sets booleans", () => {
    equal(cli('-v'), { arg: {}, args: {}, opt: { v: true }, plain: [] })
    equal(cli('-vw'), { arg: {}, args: {}, opt: { v: true, w: true }, plain: [] })
    equal(cli('-ab -b -c'), { arg: {}, args: {}, opt: { a: true, b: true, c: true }, plain: [] })
    equal(cli('-a-_'), { arg: {}, args: {}, opt: { a: true, '-': true, _: true }, plain: [] })
    equal(cli('-v lemon -s'), {
        arg: { v: 'lemon' },
        args: { v: ['lemon'] },
        opt: { v: true, s: true },
        plain: []
    })
})

test("long option sets boolean value(s)", () => {
    equal(cli('--verbose -a'), {
        arg: {},
        args: {},
        opt: { verbose: true, a: true },
        plain: []
    })
    equal(cli('--banana --apple --c -de'), {
        arg: {},
        args: {},
        opt: { banana: true, apple: true, c: true, d: true, e: true },
        plain: []
    })
})

test("options saves all key values in args", () => {
    equal(cli('--shape square triangle circle -u n i'), {
        arg: { shape: 'square', u: 'n' },
        args: { shape: ['square', 'triangle', 'circle'], u: ['n', 'i'] },
        opt: { shape: true, u: true },
        plain: []
    })
})

// ---------- ---------- ---------- arguments
test("post option arguments are saved in args", () => {
    equal(cli('a -o b c'), {
        arg: { o: 'b' },
        args: { o: ['b', 'c'] },
        opt: { o: true },
        plain: ['a']
    })
})

test("args only created from single options", () => {
    equal(cli('-ab uno --dos tres cuatro -c si'), {
        arg: { c: 'si', dos: 'tres' },
        args: { dos: ['tres', 'cuatro'], c: ['si'] },
        opt: { a: true, b: true, dos: true, c: true },
        plain: ['uno']
    })
})

test("single dash is an argument", () => {
    equal(cli('-'), { arg: {}, args: {}, opt: {}, plain: ['-'] })
})

test("a standalone delimiter is consumed", () => {
    equal(cli('--'), { arg: {}, args: {}, opt: {}, plain: [] })
})

test("arguments after -- become plain", () => {
    equal(cli('-- a -b --c --d=e'), { arg: {}, args: {}, opt: {}, plain: ['a', '-b', '--c', '--d=e'] })
    equal(cli('-- $ --'), { arg: {}, args: {}, opt: {}, plain: ['$', '--'] })
    equal(cli('-a b -- $ --'), {
        arg: { a: 'b' },
        args: { a: ['b'] },
        opt: { a: true },
        plain: ['$', '--']
    })
})

test('preserves empty strings and whitespace in positional and tagged values', () => {
    equal(clia(['', '   ', ' --help', '-o', '', ' report.txt ', '--', '', '--=value', '--=']), {
        arg: { o: '' },
        args: { o: ['', ' report.txt '] },
        opt: { o: true },
        plain: ['', '   ', ' --help', '', '--=value', '--=']
    })
    equal(clia([' -- ', 'value']).plain, [' -- ', 'value'])
})

test('the delimiter clears tagging and preserves positional order', () => {
    equal(cli('start --verbose -- foo -x'), {
        arg: {}, args: {}, opt: { verbose: true }, plain: ['start', 'foo', '-x']
    })
    for (const [input, plain, opt, args, arg] of [
        ['a -- b', ['a', 'b'], {}, {}, {}],
        ['-a -- b', ['b'], { a: true }, {}, {}],
        ['-a b -- c', ['c'], { a: true }, { a: ['b'] }, { a: 'b' }],
        ['-a -- -b', ['-b'], { a: true }, {}, {}],
        ['-- --', ['--'], {}, {}, {}],
        ['-- --a=b', ['--a=b'], {}, {}, {}],
        ['--a=b -- c', ['c'], {}, { a: ['b'] }, { a: 'b' }],
        ['-a --', [], { a: true }, {}, {}]
    ]) {
        equal(cli(input), { plain, opt, args, arg }, input)
    }
})
