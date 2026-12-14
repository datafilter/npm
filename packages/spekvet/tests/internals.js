import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { internals } from '../spec.js';

const { Spec, typeOf, measure, expect, checks, prependPath } = internals;

describe('typeOf', () => {
  const cases = [
    ['string', 'hello'],
    ['number', 42],
    ['bigint', 42n],
    ['boolean', true],
    ['symbol', Symbol('value')],
    ['undefined', undefined],
    ['null', null],
    ['object', {}],
    ['array', []],
    ['function', () => {}],
  ];

  for (const [type, input] of cases) {
    test(`classifies ${type}`, () => {
      assert.equal(typeOf(input), type);
    });
  }
});

describe('measure', () => {
  test('preserves numbers and bigints', () => {
    for (const input of [-0, 42, 42n, Infinity, NaN]) {
      assert.equal(measure(input), input);
    }
  });

  test('uses string and array lengths', () => {
    assert.equal(measure('hello'), 5);
    assert.equal(measure([1, 2]), 2);
    assert.equal(measure(new Array(3)), 3);
  });

  test('counts only own enumerable string keys on objects', () => {
    const input = Object.create({ inherited: true });
    input.visible = true;
    input[Symbol('symbol')] = true;
    Object.defineProperty(input, 'hidden', { value: true });

    assert.equal(measure(input), 1);
  });

  test('returns NaN for inputs without a supported measure', () => {
    for (const input of [undefined, null, true, Symbol('value'), () => {}]) {
      assert.equal(Number.isNaN(measure(input)), true);
    }
  });
});

describe('expect', () => {
  test('returns undefined when the predicate accepts the input', () => {
    const check = expect('custom', 'nonempty', input => input.length);

    assert.equal(check('hello'), undefined);
  });

  test('builds a mismatch preserving the supplied kind, expectation, and input', () => {
    const expected = { description: 'valid record' };
    const input = {};
    const mismatch = expect('custom', expected, () => false)(input);

    assert.deepEqual(mismatch, { kind: 'custom', expected, input });
    assert.equal(mismatch.expected, expected);
    assert.equal(mismatch.input, input);
  });
});

describe('prependPath', () => {
  test('starts a path on a mismatch without one', () => {
    const mismatch = { kind: 'custom', input: 42 };

    assert.deepEqual(prependPath(mismatch, 'name'), { ...mismatch, path: ['name'] });
    assert.equal(Object.hasOwn(mismatch, 'path'), false);
  });

  test('prepends a segment without changing the original mismatch or path', () => {
    const path = Object.freeze(['name']);
    const mismatch = Object.freeze({ kind: 'custom', input: 42, tag: 'invalid', path });
    const nested = prependPath(mismatch, 0);

    assert.deepEqual(nested, { ...mismatch, path: [0, 'name'] });
    assert.notEqual(nested, mismatch);
    assert.notEqual(nested.path, path);
    assert.deepEqual(path, ['name']);
  });
});

describe('Spec with custom checks', () => {
  test('accepts checks built by the exported check builders', () => {
    const check = checks.min(3);
    const value = new Spec(check);

    assert.equal(check('abc'), undefined);
    assert.deepEqual(check('ab'), { kind: 'min', expected: 3, input: 'ab' });
    assert.equal(value.assert('abc'), 'abc');
  });

  test('assert returns the input when a custom check succeeds', () => {
    const value = new Spec(input => input === 1 ? undefined : { kind: 'custom', input });

    assert.equal(value.assert(1), 1);
  });

  test('assert throws with a custom mismatch and accepts a message override', () => {
    const mismatch = { kind: 'custom', input: 2 };
    const value = new Spec(() => mismatch);

    assert.throws(() => value.assert(2), error => {
      assert.ok(error instanceof Error);
      assert.equal(error.cause, mismatch);
      assert.equal(error.input, 2);
      return true;
    });
    assert.throws(() => value.assert(2, 'Must be one'), { message: 'Must be one' });
  });

  test('passes the original input to the check', () => {
    const input = {};
    let received;
    const value = new Spec(value => { received = value; });

    assert.equal(value.diff(input), undefined);
    assert.equal(received, input);
  });

  test('returns an untagged mismatch by identity', () => {
    const mismatch = Object.freeze({ kind: 'custom', input: 42 });
    const value = new Spec(() => mismatch);

    assert.equal(value.diff(42), mismatch);
  });

  test('copies a mismatch when assigning a tag without changing the original', () => {
    const mismatch = Object.freeze({ kind: 'custom', input: 42 });
    const value = new Spec(() => mismatch).tag('assigned');
    const tagged = value.diff(42);

    assert.deepEqual(tagged, { kind: 'custom', input: 42, tag: 'assigned' });
    assert.notEqual(tagged, mismatch);
    assert.equal(Object.hasOwn(mismatch, 'tag'), false);
  });

  test('returns the prior mismatch without running the next check', () => {
    const mismatch = { kind: 'custom', input: 42 };
    const prior = new Spec(() => mismatch);
    let calls = 0;
    const value = new Spec(() => { calls++; }, prior);

    assert.equal(value.diff(42), mismatch);
    assert.equal(calls, 0);
  });
});
