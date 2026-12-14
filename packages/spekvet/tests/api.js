import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAssertion, spec } from '../spec.js';

describe('schema conversion', () => {
  test('preserves an existing spec', () => {
    assert.equal(spec(spec.string), spec.string);
    assert.equal(spec(spec(spec(spec.number))), spec.number);
  });

  test('converts primitive values into literal specs', () => {
    for (const value of [42, 'hello', true, 42n, Symbol('value'), null, NaN]) {
      assert.equal(spec(value).diff(value), undefined);
      assert.deepEqual(spec(value).diff(undefined), {
        kind: 'literal', expected: value, input: undefined
      });
    }
  });

  test('converts functions into predicate specs', () => {
    const isPositive = value => value > 0;
    const positive = spec(isPositive);

    assert.equal(positive.diff(5), undefined);
    assert.deepEqual(positive.diff(-5), {
      kind: 'predicate', expected: String(isPositive), input: -5
    });
  });

  test('captures a custom predicate description during construction', () => {
    const isPositive = value => value > 0;
    let conversions = 0;
    isPositive.toString = () => {
      conversions++;
      return 'positive number';
    };
    const positive = spec(isPositive);
    isPositive.toString = () => 'changed description';

    assert.equal(positive.diff(1), undefined);
    for (const input of [0, -1]) {
      assert.deepEqual(positive.diff(input), {
        kind: 'predicate', expected: 'positive number', input
      });
    }
    assert.equal(conversions, 1);
  });

  test('supports predicates that distinguish class instances from plain objects', () => {
    class User {
      constructor(name) {
        this.name = name;
      }
    }
    const user = spec(input => input instanceof User);

    assert.equal(user.diff(new User('Alice')), undefined);
    assert.equal(user.diff({ name: 'Alice' }).kind, 'predicate');
  });

  test('uses the truthiness of predicate results', () => {
    const nonempty = spec(value => value.length);

    assert.equal(nonempty.diff('hello'), undefined);
    assert.equal(nonempty.diff('').kind, 'predicate');
  });

  test('distinguishes different literals of the same type', () => {
    for (const [expected, input] of [[42, 43], ['hello', 'world']]) {
      assert.deepEqual(spec(expected).diff(input), { kind: 'literal', expected, input });
    }
  });

  test('rejects an undefined schema during construction', () => {
    assert.throws(() => spec(undefined), TypeError);
  });

  test('rejects an undefined property schema during construction', () => {
    assert.throws(() => spec({ name: spec.sting }), TypeError);
  });

  test('propagates predicate exceptions unchanged through diff and assert', () => {
    const failure = new Error('predicate failed');
    const predicate = () => { throw failure; };

    for (const value of [spec(predicate), spec.defined.and(predicate)]) {
      assert.throws(() => value.diff(1), error => error === failure);
      assert.throws(() => value.assert(1), error => error === failure);
    }
    assert.equal(Object.hasOwn(failure, 'code'), false);
    assert.equal(Object.hasOwn(failure, 'cause'), false);
    assert.equal(Object.hasOwn(failure, 'input'), false);
  });

  test('rejects holes in tuple schemas during construction', () => {
    assert.throws(() => spec([spec.string, , spec.number]), TypeError);
  });

  test('rejects a hole in a single-element schema during construction', () => {
    assert.throws(() => spec(new Array(1)), TypeError);
  });

  test('currently accepts unsupported Promise predicate results as truthy', () => {
    const predicate = async () => false;

    for (const value of [spec(predicate), spec.defined.and(predicate)]) {
      assert.equal(value.diff(1), undefined);
      assert.equal(value.assert(1), 1);
    }
  });
});

describe('type specs', () => {
  const cases = [
    ['string', '', String],
    ['number', 42, '42'],
    ['bigint', 42n, 42],
    ['boolean', false, 0],
    ['symbol', Symbol('value'), 'value'],
    ['null', null, undefined],
    ['undefined', undefined, null],
    ['object', {}, []],
    ['array', [], { length: 0 }],
    ['function', () => {}, {}],
  ];

  for (const [type, valid, invalid] of cases) {
    test(`${type} accepts its type and reports a different type`, () => {
      assert.equal(spec[type].diff(valid), undefined);
      assert.deepEqual(spec[type].diff(invalid), {
        kind: 'type', expected: type === 'number' ? 'finite number' : type, input: invalid
      });
    });
  }

  test('number rejects non-finite values and bigints', () => {
    for (const input of [NaN, Infinity, -Infinity, JSON.parse('1e400'), 10n]) {
      assert.deepEqual(spec.number.diff(input), {
        kind: 'type', expected: 'finite number', input
      });
    }
  });

  test('number accepts finite extremes and negative zero', () => {
    for (const input of [-0, Number.MAX_VALUE, -Number.MAX_VALUE]) {
      assert.equal(spec.number.diff(input), undefined);
    }
  });

  test('object accepts objects without a prototype and rejects null', () => {
    assert.equal(spec.object.diff(Object.create(null)), undefined);
    assert.deepEqual(spec.object.diff(null), {
      kind: 'type', expected: 'object', input: null
    });
  });

  test('function accepts async functions', () => {
    assert.equal(spec.function.diff(async () => {}), undefined);
  });
});

describe('literal specs', () => {
  test('matches objects, arrays, and functions by identity', () => {
    for (const [value, other] of [[{}, {}], [[], []], [() => {}, () => {}]]) {
      const literal = spec.literal(value);

      assert.equal(literal.diff(value), undefined);
      assert.deepEqual(literal.diff(other), {
        kind: 'literal', expected: value, input: other
      });
    }
  });

  test('reports the expected literal on a mismatch', () => {
    assert.deepEqual(spec.literal(42).diff(43), {
      kind: 'literal', expected: 42, input: 43
    });
  });

  test('matches NaN and treats positive and negative zero as equal', () => {
    assert.equal(spec.literal(NaN).diff(NaN), undefined);
    assert.equal(spec.literal(0).diff(-0), undefined);
    assert.equal(spec.literal(-0).diff(0), undefined);
  });

  test('can explicitly match undefined', () => {
    assert.equal(spec.literal(undefined).diff(undefined), undefined);
    assert.deepEqual(spec.literal(undefined).diff(null), {
      kind: 'literal', expected: undefined, input: null
    });
  });
});

describe('diff', () => {
  test('returns undefined for a matching input', () => {
    assert.equal(spec.number.diff(42), undefined);
  });

  test('returns a mismatch for a failing input', () => {
    assert.deepEqual(spec.number.diff('hello'), {
      kind: 'type', expected: 'finite number', input: 'hello'
    });
  });
});

describe('assert', () => {
  test('returns the original input on success', () => {
    const input = { value: 42 };

    assert.equal(spec({ value: spec.number }).assert(input), input);
    assert.equal(spec.number.assert(42), 42);
  });

  test('returns a validated function that remains callable', () => {
    const square = value => value * value;
    const validated = spec.function.assert(square);

    assert.equal(validated, square);
    assert.equal(validated(4), 16);
  });

  test('throws an Error with the mismatch and original input', () => {
    const input = { value: 42 };

    assert.throws(() => spec({ value: spec.string }).assert(input), error => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, 'Assertion failed');
      assert.equal(error.code, 'spekvet.assert');
      assert.deepEqual(error.cause, {
        kind: 'type', expected: 'string', input: 42, path: ['value']
      });
      assert.equal(error.input, input);
      return true;
    });
  });

  test('preserves a nested measurement mismatch when using a custom message', () => {
    const input = { username: 'al' };

    assert.throws(() => spec({ username: spec.string.min(3) }).assert(input, 'Too short'), error => {
      assert.ok(error instanceof Error);
      assert.equal(error.input, input);
      assert.deepEqual(error.cause, {
        kind: 'min', expected: 3, input: 'al', path: ['username']
      });
      return true;
    });
  });

  test('uses the default message without converting diagnostic tags', () => {
    let conversions = 0;
    const throwingTag = {
      [Symbol.toPrimitive]() {
        conversions++;
        throw new Error('Tag must not be converted');
      }
    };
    for (const tag of [0, Object.create(null), [Symbol('code')], throwingTag]) {
      assert.throws(() => spec.number.tag(tag).assert('hello'), error => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, 'Assertion failed');
        assert.equal(error.cause.tag, tag);
        assert.equal(error.cause.kind, 'type');
        assert.equal(error.input, 'hello');
        return true;
      });
    }
    assert.equal(conversions, 0);
  });

  test('throws with a custom message, including an empty string', () => {
    const number = spec.number.tag('number required');

    for (const message of ['Custom message', '']) {
      assert.throws(() => number.assert('hello', message), error => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, message);
        assert.equal(error.code, 'spekvet.assert');
        assert.equal(error.cause.tag, 'number required');
        assert.equal(error.input, 'hello');
        return true;
      });
    }
  });

  test('includes the mismatch and input in JSON serialization', () => {
    assert.throws(() => spec.string.assert(42), error => {
      assert.deepEqual(JSON.parse(JSON.stringify(error)), {
        code: 'spekvet.assert',
        cause: { kind: 'type', expected: 'string', input: 42 },
        input: 42
      });
      return true;
    });
  });

  test('uses the default message when the explicit message is nullish', () => {
    for (const message of [null, undefined]) {
      assert.throws(() => spec.number.tag(0).assert('hello', message), { message: 'Assertion failed' });
      assert.throws(() => spec.number.assert('hello', message), { message: 'Assertion failed' });
    }
  });
});

describe('createAssertion', () => {
  test('compiles a raw schema once and returns each successful input by identity', () => {
    let compilations = 0;
    const check = createAssertion({
      get name() {
        compilations++;
        return spec.string;
      }
    }, () => assert.fail('Unexpected error factory call'));

    assert.equal(compilations, 1);
    for (const input of [{ name: 'Ada' }, { name: 'Grace', extra: true }]) {
      assert.equal(check(input), input);
    }
    assert.equal(compilations, 1);
  });

  test('passes completed diagnostics and the resolved message to the factory', () => {
    const schema = spec({ members: [{ name: spec.string.tag('name-required') }] });
    const input = { members: [{ name: 42 }] };
    const details = [];
    const check = createAssertion(schema, detail => {
      details.push(detail);
      return new RangeError(detail.message);
    });

    for (const [message, resolved] of [
      [undefined, 'Assertion failed'], [null, 'Assertion failed'],
      ['Invalid member', 'Invalid member'], ['', '']
    ]) {
      assert.throws(() => check(input, message), { name: 'RangeError', message: resolved });
      assert.equal(details.length, 1);
      const [detail] = details.splice(0);
      assert.equal(detail.input, input);
      assert.deepEqual(detail.mismatch, {
        kind: 'type', expected: 'string', input: 42,
        path: ['members', 0, 'name'], tag: 'name-required'
      });
      assert.equal(detail.message, resolved);
    }
  });

  test('throws the exact application error without attaching diagnostics', () => {
    const failure = new Error('Invalid registration');
    const check = createAssertion({ password: spec.string.min(12) }, () => failure);

    assert.throws(() => check({ password: 'short' }), error => error === failure);
    for (const key of ['code', 'input', 'cause']) {
      assert.equal(Object.hasOwn(failure, key), false);
    }
  });

  test('rejects invalid factories when creating the assertion', () => {
    for (const toError of [undefined, null, new Error('Invalid input')]) {
      assert.throws(() => createAssertion(spec.string, toError), {
        name: 'TypeError', message: 'createAssertion requires a toError function.'
      });
    }
  });

  test('propagates predicate and lazy resolver exceptions unchanged', () => {
    const failure = new Error('check failed');
    const fail = () => { throw failure; };

    for (const schema of [fail, spec.lazy(fail)]) {
      const check = createAssertion(schema, () => assert.fail('Unexpected error factory call'));
      assert.throws(() => check(1), error => error === failure);
    }
  });
});

describe('chaining', () => {
  test('converts the supplied schema into a spec', () => {
    const named = spec.object.and({ name: spec.string });

    assert.equal(named.diff({ name: 'Ada' }), undefined);
    assert.deepEqual(named.diff({ name: 42 }), {
      kind: 'type', expected: 'string', input: 42, path: ['name']
    });
  });

  test('preserves a supplied spec chain and its tags', () => {
    const range = spec.number.tag('number').min(1).tag('minimum').max(3).tag('maximum');
    const chained = spec.defined.and(range);

    assert.equal(chained.diff('hello').tag, 'number');
    assert.equal(chained.diff(0).tag, 'minimum');
    assert.equal(chained.diff(4).tag, 'maximum');
    assert.equal(chained.diff(2), undefined);
  });

  test('leaves the original specs unchanged', () => {
    const number = spec.number;
    const positive = number.and(value => value > 0);

    assert.notEqual(positive, number);
    assert.equal(number.diff(-1), undefined);
    assert.equal(positive.diff(-1).kind, 'predicate');
  });

  test('checks consecutive predicates independently', () => {
    const isPositive = value => value > 0;
    const isEven = value => value % 2 === 0;
    const positiveEven = spec.number.and(isPositive).and(isEven);

    assert.equal(positiveEven.diff(4), undefined);
    assert.deepEqual(positiveEven.diff(-2), {
      kind: 'predicate', expected: String(isPositive), input: -2
    });
    assert.deepEqual(positiveEven.diff(3), {
      kind: 'predicate', expected: String(isEven), input: 3
    });
  });

  test('checks the prior spec before running an added predicate', () => {
    let calls = 0;
    const positive = spec.number.and(value => {
      calls++;
      return value > 0;
    });

    assert.deepEqual(positive.diff('hello'), {
      kind: 'type', expected: 'finite number', input: 'hello'
    });
    assert.equal(calls, 0);
    assert.equal(positive.diff(-5).kind, 'predicate');
    assert.equal(calls, 1);
    assert.equal(positive.diff(5), undefined);
    assert.equal(calls, 2);
  });

  test('can bound collection work before checking any elements', () => {
    let calls = 0;
    const element = spec(value => { calls++; return typeof value === 'string'; });
    const bounded = spec.array.max(2).and([element]);
    const input = ['a', 'b', 'c'];

    assert.deepEqual(bounded.diff(input), { kind: 'max', expected: 2, input });
    assert.equal(calls, 0);
    assert.equal(bounded.diff(['a', 'b']), undefined);
    assert.equal(calls, 2);
  });

  test('runs the receiver before a supplied spec chain', () => {
    const range = spec.number.min(1).max(3);
    const chained = spec.defined.and(range);

    assert.equal(chained.diff(undefined).kind, 'defined');
    assert.equal(chained.diff(0).kind, 'min');
  });
});

describe('tags', () => {
  test('returns a new spec without tagging the original', () => {
    const tagged = spec.number.tag('number required');

    assert.notEqual(tagged, spec.number);
    assert.equal(tagged.diff('hello').tag, 'number required');
    assert.equal(Object.hasOwn(spec.number.diff('hello'), 'tag'), false);
  });

  test('uses the final tag as a fallback throughout a chain', () => {
    const bounded = spec.number.min(1).max(3).tag('number in range');

    for (const input of ['hello', 0, 4]) {
      assert.equal(bounded.diff(input).tag, 'number in range');
    }
  });

  test('preserves an earlier check tag when that check fails', () => {
    const positive = spec.number.tag('number').and(value => value > 0).tag('positive');

    assert.equal(positive.diff('hello').tag, 'number');
    assert.equal(positive.diff(-5).tag, 'positive');
  });

  test('uses the diff argument as a fallback tag', () => {
    assert.equal(spec.number.diff('hello', 'fallback').tag, 'fallback');
    assert.equal(spec.number.tag('assigned').diff('hello', 'fallback').tag, 'assigned');
  });

  test('preserves child tags when a container supplies a fallback', () => {
    const record = spec({ value: spec.string.tag('invalid value') }).tag(false);

    assert.equal(record.diff({ value: 1 }).tag, 'invalid value');
    assert.equal(spec([spec.string.tag('invalid value')]).tag(false).diff([1]).tag, 'invalid value');
  });

  test('preserves the nearest tag through nested containers and lazy delegation', () => {
    const seats = spec.number.min(1).tag('seats');
    const booking = spec({ seats, reference: spec.string }).tag('booking');
    const request = spec({ bookings: [spec.lazy(() => booking)] }).tag('request');

    assert.equal(request.diff({ bookings: [{ seats: 0, reference: 'ABC' }] }).tag, 'seats');
    assert.equal(request.diff({ bookings: [{ seats: 1, reference: 42 }] }).tag, 'booking');
    assert.equal(request.diff({ bookings: [undefined] }).tag, 'booking');
    assert.equal(request.diff(null).tag, 'request');
    assert.deepEqual(request.diff({ bookings: [{ seats: 0, reference: 'ABC' }] }).path,
      ['bookings', 0, 'seats']);
  });

  test('preserves tuple child tags and uses fallback tags for untagged failures', () => {
    const pair = spec([spec.string.tag('name'), spec.number]).tag('pair');

    assert.equal(pair.diff([42, 1], 'fallback').tag, 'name');
    assert.equal(pair.diff(['Ada', 'bad'], 'fallback').tag, 'pair');
    assert.equal(pair.diff([]).tag, 'pair');
  });

  test('preserves every defined child tag against container and diff fallbacks', () => {
    for (const tag of [0, false, '', NaN, 0n, null, Symbol('tag'), {}]) {
      const record = spec({ value: spec.string.tag(tag) }).tag('container');
      assert.equal(record.diff({ value: 1 }, 'fallback').tag, tag);
    }
  });

  test('tags a union mismatch without replacing its branch tags', () => {
    const mismatch = spec.any(spec.string.tag('text'), spec.number.tag('number')).tag('union').diff(null);

    assert.equal(mismatch.tag, 'union');
    assert.deepEqual(mismatch.expected.map(branch => branch.tag), ['text', 'number']);
  });

  test('retags the end of an appended chain while preserving earlier tags and the source', () => {
    const range = spec.number.tag('number').min(1).tag('minimum').max(3).tag('maximum');
    const combined = spec.defined.and(range);
    const tagged = combined.tag('combined maximum');

    assert.equal(tagged.diff(0).tag, 'minimum');
    assert.equal(tagged.diff(4).tag, 'combined maximum');
    assert.equal(combined.diff(4).tag, 'maximum');
    assert.equal(range.diff(4).tag, 'maximum');
  });

  test('does not apply an earlier tag to a later untagged check', () => {
    const text = spec.string.tag('string required').min(2);

    assert.equal(text.diff('a').tag, undefined);
  });

  test('does not inherit branch tags on an untagged union mismatch', () => {
    const mismatch = spec.any(spec.string.tag('text'), spec.number.tag('number')).diff(null);

    assert.equal(Object.hasOwn(mismatch, 'tag'), false);
    assert.deepEqual(mismatch.expected.map(branch => branch.tag), ['text', 'number']);
  });

  test('clears an assigned tag with undefined', () => {
    const untagged = spec.number.tag('number required').tag(undefined);

    assert.equal(Object.hasOwn(untagged.diff('hello'), 'tag'), false);
  });

  test('preserves falsy values, symbols, and object identity as tags', () => {
    for (const tag of [0, false, '', NaN, 0n, null, Symbol('number'), {}]) {
      assert.equal(spec.number.tag(tag).diff('hello').tag, tag);
    }
  });

  test('preserves distinct symbol tags throughout a chain', () => {
    const numberTag = Symbol('number');
    const positiveTag = Symbol('positive');
    const positive = spec.number.tag(numberTag).and(value => value > 0).tag(positiveTag);

    assert.equal(positive.diff('hello').tag, numberTag);
    assert.equal(positive.diff(-1).tag, positiveTag);
  });
});

describe('measurements', () => {
  const cases = [
    ['numbers', spec.number, 2, 3, 4, 5, 6],
    ['bigints', spec.bigint, 2n, 3n, 4n, 5n, 6n],
    ['string lengths', spec.string, 'ab', 'abc', 'abcd', 'abcde', 'abcdef'],
    ['array lengths', spec.array, [1, 2], [1, 2, 3], [1, 2, 3, 4], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6]],
    ['object key counts', spec.object, { a: 1, b: 2 }, { a: 1, b: 2, c: 3 },
      { a: 1, b: 2, c: 3, d: 4 }, { a: 1, b: 2, c: 3, d: 4, e: 5 },
      { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 }],
  ];

  for (const [name, base, below, lower, middle, upper, above] of cases) {
    test(`min and max apply inclusive bounds to ${name}`, () => {
      const bounded = base.min(3).max(5);

      for (const input of [lower, middle, upper]) {
        assert.equal(bounded.diff(input), undefined);
      }
      assert.deepEqual(bounded.diff(below), { kind: 'min', expected: 3, input: below });
      assert.deepEqual(bounded.diff(above), { kind: 'max', expected: 5, input: above });
    });

    test(`size requires an exact measure for ${name}`, () => {
      const expected = typeof middle === 'bigint' ? 4n : 4;
      const sized = base.size(expected);

      assert.equal(sized.diff(middle), undefined);
      assert.deepEqual(sized.diff(lower), { kind: 'size', expected, input: lower });
      assert.deepEqual(sized.diff(upper), { kind: 'size', expected, input: upper });
    });
  }

  for (const method of ['min', 'max', 'size']) {
    test(`${method} is available without a preceding type spec`, () => {
      assert.equal(spec[method](3).diff('abc'), undefined);
      assert.deepEqual(spec[method](3).diff(null), {
        kind: method, expected: 3, input: null
      });
    });
  }

  test('applies standalone size checks to arrays', () => {
    assert.equal(spec.size(2).diff([1, 2]), undefined);
  });

  test('rejects a measurement on a boolean even when its type check succeeds', () => {
    assert.deepEqual(spec.boolean.min(1).diff(true), { kind: 'min', expected: 1, input: true });
  });

  test('measures emoji strings in UTF-16 code units', () => {
    const emoji = '🙂';

    assert.equal(spec.string.size(2).assert(emoji), emoji);
    assert.equal(spec.size(2).assert(emoji), emoji);
    assert.deepEqual(spec.string.size(1).diff(emoji), {
      kind: 'size', expected: 1, input: emoji
    });
  });

  test('object size counts only own enumerable string keys', () => {
    const input = Object.create({ inherited: true });
    input.visible = true;
    input[Symbol('symbol')] = true;
    Object.defineProperty(input, 'hidden', { value: true });

    assert.equal(spec.object.size(1).diff(input), undefined);
  });

  test('size uses strict equality for numeric measurements', () => {
    assert.deepEqual(spec.size(42).diff(42n), { kind: 'size', expected: 42, input: 42n });
    assert.deepEqual(spec.size(NaN).diff(NaN), { kind: 'size', expected: NaN, input: NaN });
  });

  test('standalone bounds and sizes can accept infinities', () => {
    assert.equal(spec.min(0).diff(Infinity), undefined);
    assert.equal(spec.max(0).diff(-Infinity), undefined);
    assert.equal(spec.size(Infinity).diff(Infinity), undefined);
    assert.equal(spec.size(-Infinity).diff(-Infinity), undefined);
  });
});

describe('object inputs', () => {
  test('checks declared properties and accepts additional properties', () => {
    const record = spec({ a: spec.string, b: spec.number });
    const input = { a: 'hello', b: 123, extra: 'field' };

    assert.equal(record.diff(input), undefined);
    assert.equal(record.assert(input), input);
    assert.equal(input.extra, 'field');
  });

  test('composes nested schemas with reusable chains and optional properties', () => {
    const port = spec.number.and(Number.isInteger).min(1).max(65535);
    const config = spec({
      server: { host: spec.string.min(1), port },
      email: spec.optional(spec.string)
    });

    assert.equal(config.diff({ server: { host: 'localhost', port: 8080 } }), undefined);
    assert.equal(config.diff({ server: { host: 'localhost', port: 8080 }, email: 'a@b.test' }), undefined);
    assert.deepEqual(config.diff({ server: { host: 'localhost', port: '8080' } }), {
      kind: 'type', expected: 'finite number', input: '8080', path: ['server', 'port']
    });
  });

  test('can require closed objects through an added predicate', () => {
    const allowedKeys = ['a', 'b'];
    const record = spec({ a: spec.string, b: spec.number })
      .and(input => Object.keys(input).every(key => allowedKeys.includes(key)));

    assert.equal(record.diff({ a: 'ok', b: 1 }), undefined);
    assert.equal(record.diff({ a: 'ok', b: 1, extra: 'bad' }).kind, 'predicate');
  });

  test('requires property values described by defined to be defined', () => {
    const record = spec({ id: spec.number, document: spec.defined });

    assert.equal(record.diff({ id: 1, document: 'hello' }), undefined);
    assert.equal(record.diff({ id: 1, document: { meta: { pages: 2 } } }), undefined);
    const mismatch = record.diff({ id: 1 });
    assert.equal(mismatch.kind, 'defined');
    assert.deepEqual(mismatch.path, ['document']);
  });

  test('rejects non-objects before checking properties', () => {
    assert.deepEqual(spec({ name: spec.string }).diff(null), {
      kind: 'type', expected: 'object', input: null
    });
  });

  test('checks missing properties as undefined', () => {
    assert.deepEqual(spec({ name: spec.string }).diff({}), {
      kind: 'type', expected: 'string', input: undefined, path: ['name']
    });
    assert.equal(spec({ name: spec.optional(spec.string) }).diff({}), undefined);
  });

  test('accepts inherited input properties', () => {
    assert.equal(spec({ name: spec.string }).diff(Object.create({ name: 'Ada' })), undefined);
  });

  test('checks inherited enumerable schema keys', () => {
    assert.deepEqual(spec(Object.create({ name: spec.string })).diff({ name: 42 }).path, ['name']);
  });

  test('ignores symbol schema keys', () => {
    assert.equal(spec({ [Symbol('ignored')]: spec.string }).diff({}), undefined);
  });

  test('checks __proto__ as a property name', () => {
    const record = spec({ ['__proto__']: spec.string });

    assert.equal(record.diff(JSON.parse('{"__proto__":"ok"}')), undefined);
    assert.deepEqual(record.diff(JSON.parse('{"__proto__":1}')), {
      kind: 'type', expected: 'string', input: 1, path: ['__proto__']
    });
  });
});

describe('array inputs', () => {
  test('accepts any array with an empty schema', () => {
    const array = spec([]);

    assert.equal(array.diff([]), undefined);
    assert.equal(array.diff([1, '2', null]), undefined);
    assert.deepEqual(array.diff({}), { kind: 'type', expected: 'array', input: {} });
  });

  test('checks every element with a single-element schema', () => {
    const numbers = spec([spec.number]);

    assert.equal(numbers.diff([1, 2, 3]), undefined);
    assert.deepEqual(numbers.diff([1, '2']), {
      kind: 'type', expected: 'finite number', input: '2', path: [1]
    });
  });

  test('rejects non-arrays before checking elements', () => {
    assert.deepEqual(spec([spec.number]).diff({ length: 0 }), {
      kind: 'type', expected: 'array', input: { length: 0 }
    });
  });

  test('accepts an empty array with a single-element schema', () => {
    assert.equal(spec([spec.number]).diff([]), undefined);
  });

  test('checks holes as undefined', () => {
    assert.deepEqual(spec([spec.number]).diff([1, , 3]), {
      kind: 'type', expected: 'finite number', input: undefined, path: [1]
    });
  });

  test('accepts holes when the element spec accepts undefined', () => {
    assert.equal(spec([spec.optional(spec.number)]).diff([1, , 3]), undefined);
  });
});

describe('tuple inputs', () => {
  test('checks each position against its corresponding spec', () => {
    const tuple = spec([spec.string, spec.number]);

    assert.equal(tuple.diff(['hello', 42]), undefined);
    assert.deepEqual(tuple.diff([123, 42]), {
      kind: 'type', expected: 'string', input: 123, path: [0]
    });
    assert.deepEqual(tuple.diff(['hello', '42']), {
      kind: 'type', expected: 'finite number', input: '42', path: [1]
    });
  });

  test('requires the specified length', () => {
    const tuple = spec([spec.string, spec.number]);

    for (const input of [['hello'], ['hello', 42, 'extra']]) {
      assert.deepEqual(tuple.diff(input), { kind: 'size', expected: 2, input });
    }
  });

  test('rejects non-arrays before checking their length', () => {
    assert.deepEqual(spec([spec.string, spec.number]).diff('ab'), {
      kind: 'type', expected: 'array', input: 'ab'
    });
  });
});

describe('mismatch paths', () => {
  test('tracks nested object keys and array indexes to the failing input', () => {
    const users = spec({ users: [{ id: spec.number, tags: [spec.string] }] });

    assert.deepEqual(users.diff({ users: [{ id: 1, tags: ['admin', 123] }] }), {
      kind: 'type', expected: 'string', input: 123, path: ['users', 0, 'tags', 1]
    });
  });

  test('retains the property path of a failing nested union', () => {
    const items = spec({ items: [{ value: spec.any(spec.string, spec.number) }] });

    assert.deepEqual(items.diff({ items: [{ value: false }] }), {
      kind: 'any',
      expected: [
        { kind: 'type', expected: 'string', input: false },
        { kind: 'type', expected: 'finite number', input: false }
      ],
      input: false,
      path: ['items', 0, 'value']
    });
  });

  test('keeps paths inside union alternatives relative to the union input', () => {
    const config = spec({ database: spec.optional({ retries: spec.number.min(0) }) });
    const database = { retries: -5 };

    assert.equal(config.diff({}), undefined);
    assert.deepEqual(config.diff({ database }), {
      kind: 'any',
      expected: [
        { kind: 'type', expected: 'undefined', input: database },
        { kind: 'min', expected: 0, input: -5, path: ['retries'] }
      ],
      input: database,
      path: ['database']
    });
  });

  test('distinguishes numeric property names from array indexes', () => {
    assert.deepEqual(spec({ '0': [spec.string] }).diff({ '0': [42] }).path, ['0', 0]);
  });
});

describe('defined', () => {
  test('accepts every value except undefined and returns the original input', () => {
    for (const input of [0, false, '', null, {}, [], NaN, Infinity, -Infinity, 0n, Symbol('value'), () => {}]) {
      assert.equal(spec.defined.diff(input), undefined);
      assert.equal(spec.defined.assert(input), input);
    }
    assert.deepEqual(spec.defined.diff(undefined), {
      kind: 'defined', expected: 'defined', input: undefined
    });
    assert.throws(() => spec.defined.assert(undefined), error => {
      assert.equal(error.message, 'Assertion failed');
      assert.equal(error.input, undefined);
      assert.deepEqual(error.cause, { kind: 'defined', expected: 'defined', input: undefined });
      return true;
    });
  });

  test('preserves paths, tags, and immutable composition', () => {
    const tagged = spec.defined.tag('required');
    const record = spec({ payload: tagged });
    assert.deepEqual(record.diff({}), {
      kind: 'defined', expected: 'defined', input: undefined, tag: 'required', path: ['payload']
    });
    assert.equal(record.diff(Object.create({ payload: null })), undefined);
    assert.deepEqual(spec.defined.diff(undefined, 'fallback'), {
      kind: 'defined', expected: 'defined', input: undefined, tag: 'fallback'
    });
    assert.equal(tagged.diff(undefined, 'fallback').tag, 'required');
    assert.throws(() => tagged.assert(undefined), error => {
      assert.equal(error.cause.tag, 'required');
      return true;
    });
    assert.equal(spec.defined.and(spec.string).diff(null).kind, 'type');
    assert.equal(spec.defined.diff(null), undefined);
    assert.equal(Object.hasOwn(spec.defined.diff(undefined), 'tag'), false);
    assert.equal(spec(spec.defined), spec.defined);
  });
});

describe('any', () => {
  test('rejects empty alternatives during construction', () => {
    for (const construct of [() => spec.any(), () => spec.any(...[])]) {
      assert.throws(construct, { name: 'TypeError', message: 'spec.any requires at least one schema.' });
    }
    assert.throws(() => spec.any(undefined), TypeError);
  });

  test('keeps single alternatives wrapped and evaluates each input once', () => {
    const union = spec.any(spec.string.tag('branch')).tag('union');
    assert.equal(union.diff('Ada'), undefined);
    assert.deepEqual(spec({ name: union }).diff({ name: 42 }), {
      kind: 'any', expected: [{ kind: 'type', expected: 'string', input: 42, tag: 'branch' }],
      input: 42, tag: 'union', path: ['name']
    });
    assert.equal(Object.hasOwn(spec.any(spec.string.tag('branch')).diff(42), 'tag'), false);
    let calls = 0;
    const predicateUnion = spec.any(value => { calls++; return value === 1; });
    assert.equal(predicateUnion.diff(1), undefined);
    assert.equal(calls, 1);
    assert.equal(predicateUnion.diff(2).kind, 'any');
    assert.equal(calls, 2);
    assert.deepEqual(spec.any({ names: [spec.string] }).diff({ names: [42] }).expected[0].path, ['names', 0]);
  });

  test('accepts an input matching any supplied schema', () => {
    const union = spec.any(spec.string, spec.number, false);

    assert.equal(union.diff('hello'), undefined);
    assert.equal(union.diff(42), undefined);
    assert.equal(union.diff(false), undefined);
    assert.equal(union.diff(true).kind, 'any');
  });

  test('composes predicate alternatives and optional literals in object schemas', () => {
    const character = spec({
      type: spec.optional('Paladin'),
      level: spec.any(spec(value => value === 7), spec(value => value % 2 === 0))
    });

    assert.equal(character.diff({ level: 7 }), undefined);
    assert.equal(character.diff({ level: 20 }), undefined);
    assert.deepEqual(character.diff({ level: 9 }).path, ['level']);
    assert.deepEqual(character.diff({ type: 'Wizard', level: 7 }).path, ['type']);
  });

  test('stops evaluating alternatives after a match', () => {
    let calls = 0;
    const union = spec.any(spec.number, () => { calls++; return false; });

    assert.equal(union.diff(42), undefined);
    assert.equal(calls, 0);
  });

  test('reports each mismatch in schema order when all alternatives fail', () => {
    assert.deepEqual(spec.any(spec.string, spec.number).diff(true), {
      kind: 'any',
      expected: [
        { kind: 'type', expected: 'string', input: true },
        { kind: 'type', expected: 'finite number', input: true }
      ],
      input: true
    });
  });

  test('evaluates a failing alternative only once', () => {
    let calls = 0;
    const isValid = () => Boolean(calls++);

    assert.equal(spec.any(isValid, spec.string).diff(1).kind, 'any');
    assert.equal(calls, 1);
  });

  test('can explicitly allow non-finite numbers', () => {
    const numbers = spec.any(spec.number, Infinity, -Infinity, NaN);

    for (const input of [42, Infinity, -Infinity, NaN]) {
      assert.equal(numbers.diff(input), undefined);
    }
    assert.equal(spec(value => typeof value === 'number').diff(NaN), undefined);
  });
});

describe('optional and nullable', () => {
  test('optional adds undefined to the values accepted by a schema', () => {
    const optional = spec.optional(spec.string);

    assert.equal(optional.diff('hello'), undefined);
    assert.equal(optional.diff(undefined), undefined);
    assert.equal(optional.diff(null).kind, 'any');
  });

  test('nullable adds null to the values accepted by a schema', () => {
    const nullable = spec.nullable(spec.string);

    assert.equal(nullable.diff('hello'), undefined);
    assert.equal(nullable.diff(null), undefined);
    assert.equal(nullable.diff(undefined).kind, 'any');
  });

  test('can compose to accept both null and undefined', () => {
    const value = spec.optional(spec.nullable(spec.string));

    for (const input of ['hello', null, undefined]) {
      assert.equal(value.diff(input), undefined);
    }
    assert.equal(value.diff(42).kind, 'any');
  });
});

describe('lazy', () => {
  test('defers resolution until validation and caches the resolved spec', () => {
    let resolutions = 0;
    const value = spec.lazy(() => {
      resolutions++;
      return spec.string;
    });

    assert.equal(resolutions, 0);
    assert.equal(value.diff('hello'), undefined);
    assert.equal(resolutions, 1);
    assert.deepEqual(value.diff(42), { kind: 'type', expected: 'string', input: 42 });
    assert.equal(resolutions, 1);
  });

  test('converts a resolved schema and supports recursive inputs', () => {
    let resolutions = 0;
    const tree = spec.lazy(() => {
      resolutions++;
      return { value: spec.string, children: [tree] };
    });
    const input = {
      value: 'root',
      children: [
        { value: 'child1', children: [] },
        { value: 'child2', children: [{ value: 'grandchild', children: [] }] }
      ]
    };

    assert.equal(resolutions, 0);
    assert.equal(tree.assert(input), input);
    assert.equal(resolutions, 1);
    assert.equal(tree.diff({ value: 123, children: [] }).kind, 'type');
    assert.equal(resolutions, 1);
  });

  test('requires a resolver function during construction', () => {
    assert.throws(() => spec.lazy(42), TypeError);
  });

  test('preserves mismatch details, paths, and tags in recursive inputs', () => {
    const tree = spec.lazy(() => ({
      value: spec.string.tag('invalid value'), children: [tree]
    }));

    assert.deepEqual(tree.diff({
      value: 'root',
      children: [{ value: 'child', children: [{ value: 123, children: [] }] }]
    }), {
      kind: 'type', expected: 'string', input: 123,
      tag: 'invalid value', path: ['children', 0, 'children', 0, 'value']
    });
  });

  test('caches the resolved spec even when the first validation fails', () => {
    let resolutions = 0;
    const value = spec.lazy(() => { resolutions++; return spec.string; });

    assert.equal(value.diff(42).kind, 'type');
    assert.equal(value.diff('hello'), undefined);
    assert.equal(resolutions, 1);
  });

  test('retries resolution after the resolver throws', () => {
    const failure = new Error('resolution failed');
    let resolutions = 0;
    const value = spec.lazy(() => {
      if (++resolutions === 1) {
        throw failure;
      }
      return spec.string;
    });

    assert.throws(() => value.diff('hello'), error => error === failure);
    assert.equal(value.diff('hello'), undefined);
    assert.equal(value.diff('again'), undefined);
    assert.equal(resolutions, 2);
  });

  test('retries resolution after the resolver returns an invalid schema', () => {
    let resolutions = 0;
    const value = spec.lazy(() => ++resolutions === 1 ? undefined : spec.string);

    assert.throws(() => value.diff('hello'), TypeError);
    assert.equal(value.diff('hello'), undefined);
    assert.equal(value.diff('again'), undefined);
    assert.equal(resolutions, 2);
  });
});
