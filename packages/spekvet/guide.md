# Guide to spekvet

[Tour](#tour) · [Recipes](#recipes) · [Security](#security)

## Tour

spekvet is an ECMAScript library for runtime validation and invariant checking. A spec describes what your code can assume about a value: a name is nonempty, a count is an integer, or a result meets a promised contract.

```js
import { createAssertion, spec } from 'spekvet';
```

For application use, we recommend importing spekvet into your own validation module and exporting shared specs and helpers from there. This gives you one place to customize domain rules and error handling; see [Custom errors from tags](#custom-errors-from-tags). The direct imports below keep the API examples self-contained.

Examples within each numbered section build on one another. Each section starts fresh with the import above. Text blocks show results; object formatting is illustrative.

### 1. Check a function's contract

Define a spec once, then assert where a function relies on it:

```js
const booking = spec({
  name: spec.string.min(1),
  seats: spec.number.and(Number.isSafeInteger).min(1).max(100),
});

function reserve(input) {
  const { name, seats } = booking.assert(input, 'Invalid booking');
  return `${name}: ${seats} seats`;
}

reserve({ name: 'Ada', seats: 2 });
```

```text
'Ada: 2 seats'
```

`spec({ ... })` describes the fields to check. The chain on `seats` requires a finite number, then a safe integer, then an inclusive range. `.assert()` returns the original input on success, so it fits directly into destructuring, assignments, and returns.

```js
reserve({ name: 'Ada', seats: 0 });
```

```text
Error: Invalid booking
```

An assertion stops a broken assumption at the boundary that needs it, before it causes misleading results farther away. Use `.diff()` when rejection is an outcome your code should handle instead:

```js
booking.diff({ name: 'Ada', seats: 0 });
```

```text
{ kind: 'min', expected: 1, input: 0, path: ['seats'] }
```

```js
booking.diff({ name: 'Ada', seats: 2 });
```

```text
undefined
```

A mismatch describes the failed check (`kind`), its requirement (`expected`), and the failing value (`input`). A nested failure also has a `path`, using string property keys and numeric array indexes. Root failures have no path field.

| Method | Success | Mismatch | Optional second argument |
| --- | --- | --- | --- |
| `.assert(input, message)` | Original input | Throws an `Error` | Error message |
| `.diff(input, tag)` | `undefined` | Mismatch object | Fallback diagnostic tag |

Both methods run the same checks. Assertion errors retain the mismatch in `cause` and the complete input in `input`; section 8 shows their contents.

`createAssertion(schema, toError)` accepts a raw schema or an existing spec and resolves it once. It returns an assertion function that takes `(input, message)`.

```js
class InvalidRegistrationError extends Error {
  constructor(message, field) {
    super(message);
    if (field !== undefined) {
      this.field = field;
    }
  }
}

const registration = spec({
  name: spec.string.min(1),
  password: spec.string.min(12).max(128),
});

const assertRegistration = createAssertion(
  registration,
  ({ mismatch, message }) =>
    new InvalidRegistrationError(message, mismatch.path?.[0]),
);

assertRegistration({ name: 'Ada', password: 'short' }, 'Invalid registration');
```

The assertion returns the original input on success. On a mismatch, it passes `{ mismatch, input, message }` to the factory and throws the returned error as-is. The factory can choose which diagnostics to keep. `input` is the complete asserted value and `mismatch.input` is the value at the failing check. The message defaults to `'Assertion failed'` when omitted or nullish. An empty string is preserved. Exceptions from predicates and lazy resolvers propagate unchanged.

When rejection is an expected outcome, use `.diff()` to return an application-defined result.

```js
function checkRegistration(input) {
  const mismatch = registration.diff(input);
  if (mismatch !== undefined) {
    return { ok: false, error: 'Invalid registration' };
  }
  return { ok: true, value: input };
}
```

See [Custom errors from tags](#custom-errors-from-tags) for reusable mappings from failed rules to application errors.

Specs only check values. Keep parsing and transformation in your domain models or explicit caller functions, where input assumptions and conversion order remain visible. Validation should expose a broken contract rather than silently repair it.

### 2. Choose types and exact values

Built-in type specs are ready to use:

```js
spec.string.diff('Ada');
```

```text
undefined
```

A **schema** is a description accepted by `spec()`: an object, array, predicate, primitive literal, or existing spec. A **spec** is the executable result.

| Spec | Accepts |
| --- | --- |
| `spec.string`, `spec.boolean`, `spec.bigint`, `spec.symbol` | Primitives of that type |
| `spec.number` | Finite primitive numbers |
| `spec.null`, `spec.undefined` | The corresponding value |
| `spec.object` | Non-null, non-array objects, including class instances |
| `spec.array` | Arrays |
| `spec.function` | Functions, without calling them |

```js
spec.number.diff(Infinity);
```

```text
{ kind: 'type', expected: 'finite number', input: Infinity }
```

Primitive schemas match an exact value rather than its type:

```js
spec('confirmed').diff('cancelled');
```

```text
{ kind: 'literal', expected: 'confirmed', input: 'cancelled' }
```

Literal equality treats `NaN` as equal to itself and signed zeros as equal. A literal can therefore accept values that `spec.number` rejects:

```js
[spec(NaN).diff(NaN), spec(Infinity).diff(Infinity), spec(0).diff(-0)];
```

```text
[undefined, undefined, undefined]
```

Combine types and literals when the domain needs both: `spec.any(spec.number, Infinity)` accepts finite numbers or positive infinity.

Use `spec.literal(value)` to match an object, array, or function by identity. Otherwise, these values describe shapes or predicates:

```js
const token = {};
const sameToken = spec.literal(token);
[sameToken.diff(token), sameToken.diff({}).kind];
```

```text
[undefined, 'literal']
```

`spec(undefined)` throws a `TypeError` during construction, including when `undefined` appears inside a schema. This catches mistakes such as `{ name: spec.sting }`. Use `spec.undefined` or `spec.literal(undefined)` deliberately.

### 3. Add requirements in order

A function schema is a **predicate**: truthy results accept input; falsy results produce a `predicate` mismatch. A predicate adds no implicit type check. Put any prerequisite checks first:

```js
const reference = spec.string.and(value => value.startsWith('R'));
reference.diff(42);
```

```text
{ kind: 'type', expected: 'string', input: 42 }
```

```js
reference.diff('A42');
```

```text
{ kind: 'predicate', expected: "value => value.startsWith('R')", input: 'A42' }
```

`.and(schema)` appends requirements against the same input. Earlier checks run first, and the chain stops at the first mismatch. Composition returns new specs, leaving the originals unchanged; `spec(existingSpec)` returns that same instance.

```js
const count = spec.number.and(Number.isSafeInteger).min(0);
const seats = count.min(1);
[count.diff(0), seats.diff(0).kind, spec(count) === count];
```

```text
[undefined, 'min', true]
```

#### Relationships and results

Field checks alone do not establish a relationship between fields. Add a predicate after the shape checks, then use another spec for the result:

```js
const capacity = spec({ capacity: count, used: count })
  .and(({ capacity, used }) => used <= capacity);
const remaining = spec({ remaining: count });

function remainingCapacity(input) {
  const { capacity: total, used } = capacity.assert(input, 'Invalid capacity state');
  return remaining.assert({ remaining: total - used }, 'Invalid remaining capacity');
}

remainingCapacity({ capacity: 10, used: 3 });
```

```text
{ remaining: 7 }
```

```js
capacity.diff({ capacity: 10, used: 12 });
```

```text
{
  kind: 'predicate',
  expected: '({ capacity, used }) => used <= capacity',
  input: { capacity: 10, used: 12 }
}
```

The input contract rejects overbooking before the calculation runs. The result contract checks that callers receive a record containing a nonnegative safe integer.

#### Standalone predicates

Pass a predicate directly to `spec()` when no built-in type fits. Class membership and valid contents can be separate checks:

```js
const date = spec(value => value instanceof Date);
const validDate = date.and(value => Number.isFinite(value.getTime()));
[date.diff(new Date(NaN)), validDate.diff(new Date(NaN)).kind];
```

```text
[undefined, 'predicate']
```

The instance check protects the `getTime()` call. Predicates must support `String(predicate)` for their diagnostic description; custom string representations are captured once during construction, and conversion errors propagate then. Async predicates and Promise-returning functions are unsupported. Predicates must return a synchronous truthy/falsy result: promises are not awaited or rejected, and their truthiness incorrectly accepts input even if they resolve to `false`. Perform asynchronous work in application code and await its result separately. Exceptions propagate unchanged. Predicates are ordinary ECMAScript, so they remain responsible for side effects and execution cost.

### 4. Set bounds and exact measurements

`.min()` and `.max()` are inclusive. `.size()` requires an exact measurement:

```js
const shortName = spec.string.min(2).max(20);
shortName.diff('A');
```

```text
{ kind: 'min', expected: 2, input: 'A' }
```

```js
spec.array.size(2).diff(['left']);
```

```text
{ kind: 'size', expected: 2, input: ['left'] }
```

The same methods use these measurements:

| Input | Measurement |
| --- | --- |
| Number or bigint | The value itself |
| String | Length in UTF-16 code units |
| Array | Length |
| Object | Number of own enumerable string keys |
| Other types | `NaN`, which fails these checks |

```js
[spec.bigint.min(1n).diff(2n), spec.string.size(2).diff('😀'), spec.object.size(1).diff({ a: 1 })];
```

```text
[undefined, undefined, undefined]
```

Standalone `spec.min(limit)`, `spec.max(limit)`, and `spec.size(expected)` use the same measurements without a type or finiteness check:

```js
[spec.min(2).diff('ab'), spec.max(3).diff([1, 2]), spec.size(1).diff({ a: true })];
```

```text
[undefined, undefined, undefined]
```

Use a type spec first when your contract needs one. For example, `spec.min(2)` also accepts `Infinity`. Exact size compares with `===`: `spec.size(42)` rejects `42n`, and `spec.size(NaN)` never passes. Put cheap bounds before expensive predicates so invalid inputs stop before that work begins.

### 5. Describe records and collections

Nest specs and schemas directly to describe data. A mismatch path follows the nesting to the failing value:

```js
const person = spec({ name: spec.string.min(1) });
const team = spec({ lead: person, members: [person] });

team.diff({
  lead: { name: 'Ada' },
  members: [{ name: '' }],
});
```

```text
{ kind: 'min', expected: 1, input: '', path: ['members', 0, 'name'] }
```

Object schemas check the fields they describe. `spec({})` has no field requirements, so it accepts any non-null, non-array object. Extra fields are allowed: a component can check the part of a richer record that it needs.

Add another field requirement with `.and()`. The extra `reference` field remains allowed:

```js
const booking = person.and({ seats: spec.number.and(Number.isSafeInteger).min(1) });
booking.diff({ name: 'Ada', seats: 2, reference: 'R42' });
```

```text
undefined
```

Declared fields are checked even when absent: a missing property is read as `undefined`, and whether it passes depends on its spec. Undeclared fields aren't checked.

`.and()` can also append an entire spec chain. It checks the same input against each requirement; it does not merge schemas or modify data.

#### Three array forms

```js
const latitude = spec.number.min(-90).max(90);
const longitude = spec.number.min(-180).max(180);
const station = spec({
  location: [latitude, longitude],
  visitors: [person],
  attachments: [],
});

station.diff({
  location: [51.5, -0.12],
  visitors: [{ name: 'Ada' }],
  attachments: ['photo.jpg', { source: 'manual' }],
});
```

```text
undefined
```

| Schema | Meaning |
| --- | --- |
| `[]` | Any array |
| `[schema]` | Every element must match; empty arrays pass |
| `[first, second, ...]` | An exact-length tuple with a schema per position |

Tuple checks run in this order: array type, exact length, then positions.

```js
spec([latitude, longitude]).diff([51.5]);
```

```text
{ kind: 'size', expected: 2, input: [51.5] }
```

Use `spec([person]).min(1)` for a nonempty list, `spec([person]).size(1)` for exactly one person, or `spec([]).size(0)` for an empty array. A one-entry schema always describes a list, not a one-position tuple.

Sparse input positions use ordinary indexed lookup, usually yielding `undefined`. Holes or direct `undefined` entries in an array schema are rejected during construction; use `spec.undefined` to require an undefined value, or `spec.optional(schema)` to allow undefined alongside another schema.

### 6. Allow alternatives and absence

`spec.any(...schemas)` accepts a value matching any alternative:

```js
const state = spec.any('held', 'confirmed');
state.diff('confirmed');
```

```text
undefined
```

```js
state.diff('cancelled');
```

```text
{
  kind: 'any',
  expected: [
    { kind: 'literal', expected: 'held', input: 'cancelled' },
    { kind: 'literal', expected: 'confirmed', input: 'cancelled' }
  ],
  input: 'cancelled'
}
```

Alternatives run in order, at most once each, stopping at the first match. On failure, `expected` contains each alternative's mismatch in that order. Retaining those results explains why the value failed without running predicates again.

`spec.any()` with no alternatives throws a `TypeError` during construction. A single alternative is allowed and retains the union mismatch wrapper on failure.

#### Missing, undefined, and null

```js
const booking = spec({
  reference: spec.defined,
  note: spec.optional(spec.nullable(spec.string)),
});

[
  booking.diff({ reference: 'R42' }),
  booking.diff({ reference: 'R42', note: undefined }),
  booking.diff({ reference: 'R42', note: null }),
];
```

```text
[undefined, undefined, undefined]
```

| Spec | Accepts |
| --- | --- |
| `spec.defined` | Anything except `undefined`, including `null` |
| `spec.optional(schema)` | `undefined` or a match for the schema |
| `spec.nullable(schema)` | `null` or a match for the schema |

A missing property is read as `undefined`. Optionality checks the value, not property ownership. A nullable field still needs a value unless it is also optional.

```js
booking.diff({});
```

```text
{ kind: 'defined', expected: 'defined', input: undefined, path: ['reference'] }
```

Use `spec.undefined` when a field must read as `undefined`; it accepts both a missing property and an explicit `undefined`.

### 7. Label failures

Use tags for domain labels or message keys while `kind` continues to describe the failed rule. A container tag supplies a fallback; it does not override tags on nested specs:

```js
spec.string.min(1).tag('name-required').diff('');
```

```text
{ kind: 'min', expected: 1, input: '', tag: 'name-required' }
```

#### Tags through chains

```js
const count = spec.number.tag('number required')
  .and(Number.isSafeInteger).min(0).max(100).tag('invalid count');

[count.diff('3').tag, count.diff(1.5).tag, count.diff(-1).tag];
```

```text
['number required', 'invalid count', 'invalid count']
```

`.tag(value)` labels the last check and supplies a fallback to earlier untagged checks. Earlier explicit tags win. Checks added after a tag remain untagged until another tag follows them. `.and(existingSpec)` preserves the appended chain's tags.

The second argument to `.diff()` supplies another fallback; it does not replace an explicit tag:

```js
[spec.number.diff('3', 'fallback').tag, count.diff('3', 'fallback').tag];
```

```text
['fallback', 'number required']
```

Tags may be any value, including symbols, objects, `false`, `0`, and `null`. Repeating `.tag()` replaces the same last check's label; `.tag(undefined)` clears it without clearing earlier labels. See [Translating tagged errors](#translating-tagged-errors) for an application of symbol tags.

#### Tags on nested specs

Container tags supply fallbacks: an existing child tag is preserved through objects, arrays, tuples, and lazy delegation. A union tag labels the outer mismatch and preserves its branch tags:

```js
const name = spec.string.min(2).tag('invalid name');
const person = spec({ name });
const maybeName = spec.optional(name).tag('invalid optional name');

[
  person.diff({ name: 'A' }).tag,
  person.tag('invalid person').diff({ name: 'A' }).tag,
  maybeName.diff('A').tag,
  maybeName.diff('A').expected[1].tag,
];
```

```text
['invalid name', 'invalid name', 'invalid optional name', 'invalid name']
```

An untagged union does not inherit its branches' tags.

### 8. Read errors and nested diagnostics

An assertion error is a native `Error`. Its `cause` holds the mismatch; its `input` holds the original, complete value:

```js
const booking = spec({ name: spec.string });
const input = { name: 42 };
let failure;

try {
  booking.assert(input, 'Invalid booking');
} catch (error) {
  failure = error;
}

[failure.message, failure.cause, failure.input === input];
```

```text
['Invalid booking', { kind: 'type', expected: 'string', input: 42, path: ['name'] }, true]
```

`error.code === 'spekvet.assert'` lets error boundaries identify assertion failures for logging, metrics, or routing; exceptions from predicates and resolvers propagate unchanged without being given this code.

An explicit non-nullish message wins, including `''`. Otherwise `.assert()` uses `Assertion failed`. Tags remain in `error.cause.tag`; they are not converted into message text. Passing `null` or `undefined` selects the default message.

The mismatch path locates the failure in the data; the error stack locates the assertion in the program. `code`, `cause`, and `input` are enumerable and retain the actual values, so they can reach logs or JSON serialization. Native `message` and `stack` are normally non-enumerable; include them explicitly when preparing a serialized error. Normal JSON limitations still apply. A `.diff()` mismatch also retains its failing input; see the [sensitive-data recipe](#sensitive-values-in-errors).

#### Paths through unions

Optional and nullable specs are unions. For a union nested in a shape, the outer path locates the union, while each branch's path is relative to that union's input:

```js
const config = spec({
  database: spec.optional({ ports: [spec.number.min(1)] }),
});
config.diff({ database: { ports: [0] } });
```

```text
{
  kind: 'any',
  expected: [
    { kind: 'type', expected: 'undefined', input: { ports: [0] } },
    { kind: 'min', expected: 1, input: 0, path: ['ports', 0] }
  ],
  input: { ports: [0] },
  path: ['database']
}
```

The full location of that branch's failing value is `['database', 'ports', 0]`.

The meaning of `expected` depends on the failed check:

| `kind` | `expected` |
| --- | --- |
| `type` | Type description, such as `'finite number'` |
| `literal` | Required literal value |
| `predicate` | String representation of the predicate |
| `defined` | `'defined'` |
| `min`, `max`, `size` | Bound or exact measurement |
| `any` | One mismatch per alternative |

### 9. Make object policies explicit

Shape checks use ordinary ECMAScript property lookup. Inherited input properties can satisfy a requirement:

```js
const person = spec({ name: spec.string });
person.diff(Object.create({ name: 'Ada' }));
```

```text
undefined
```

Object schemas include inherited enumerable string keys and ignore symbol keys. `spec.object` accepts class instances and does not impose a plain-object prototype.

Add a predicate when your application needs a stricter policy. This one rejects extra own enumerable string keys:

```js
const onlyNamed = person.and(value =>
  Object.keys(value).every(key => key === 'name')
);
onlyNamed.diff({ name: 'Ada', age: 36 }).kind;
```

```text
'predicate'
```

Extra-key restrictions, ownership requirements, and prototype restrictions are separate policies. Keeping them in caller code makes the choice visible; the [plain-object recipe](#checking-for-a-plain-object) demonstrates a prototype restriction.

### 10. Defer a recursive schema

`spec.lazy(resolve)` delays schema construction until the first validation, allowing a spec to refer to itself after its binding is initialized:

```js
const tree = spec.lazy(() => ({
  value: spec.string,
  children: [tree],
}));

tree.diff({ value: 'root', children: [{ value: 1, children: [] }] });
```

```text
{ kind: 'type', expected: 'string', input: 1, path: ['children', 0, 'value'] }
```

The resolver must be a function and may return any accepted schema. Once its result is successfully converted to a spec, that spec is cached, even if validation fails. Resolver or conversion errors propagate and are retried on the next call.

Delegation preserves the resolved spec's mismatch details and paths. Lazy resolution provides no cycle detection or depth limit for input; choose those limits at the application boundary.

The module also exports `internals` for experimental access to implementation details. Those details have no compatibility promise.

## Recipes

Common patterns for code that already uses specs. Each recipe stands alone; later snippets continue its setup. Field relationships are covered in [Relationships and results](#relationships-and-results).

### Custom errors from tags

Import spekvet into an application module and export the validation interface your application needs. Choose tag-based errors when tags have consistent application meaning in the calling context. Tags can describe a failed rule or domain condition; the caller also knows whether the value came from a request, server response, or configuration file.

This module maps diagnostic tags to error factories and accepts an optional factory for boundary-specific classification; successful validation returns the original input. It uses `.diff()` directly, so no generic assertion error needs to be caught or translated.

```js
// validation.js
import { spec } from 'spekvet';

export { spec };
export const invalidSeats = Symbol('invalid-seats');
export const invalidBooking = Symbol('invalid-booking');

export class InputError extends Error {
  constructor(code, message, mismatch) {
    super(message, { cause: mismatch });
    this.name = 'InputError';
    this.code = code;
  }
}

export class InvalidSeatsError extends RangeError {
  constructor(mismatch) {
    super('Seats must be a positive integer.', { cause: mismatch });
    this.name = 'InvalidSeatsError';
    this.code = 'INVALID_SEATS';
  }
}

const errors = new Map([
  [invalidSeats, mismatch => new InvalidSeatsError(mismatch)],
  [invalidBooking, mismatch =>
    new InputError('INVALID_BOOKING', 'Invalid booking.', mismatch)],
]);

const defaultError = mismatch =>
  new InputError('INVALID_INPUT', 'Invalid input.', mismatch);

export function assertValid(schema, input, makeError) {
  const mismatch = schema.diff(input);
  if (mismatch !== undefined) {
    const factory = makeError ?? errors.get(mismatch.tag) ?? defaultError;
    throw factory(mismatch);
  }
  return input;
}
```

Define reusable specs using the shared tags, then call the wrapper:

```js
// booking.js
import {
  spec, assertValid, invalidSeats, invalidBooking,
} from './validation.js';

const seats = spec.number.and(Number.isSafeInteger).min(1).tag(invalidSeats);
const booking = spec({ seats, reference: spec.string }).tag(invalidBooking);

export const assertBooking = input => assertValid(booking, input);

assertBooking({ seats: 2, reference: 'ABC' }); // Returns the original object
assertBooking({ seats: 0, reference: 'ABC' }); // Throws InvalidSeatsError: INVALID_SEATS
assertBooking({ seats: 2, reference: 42 });    // Throws InputError: INVALID_BOOKING
```

Container tags are fallbacks: `invalidSeats` survives enclosing booking, array, object, and lazy specs. An invalid reference receives `invalidBooking`; unknown or absent tags use `defaultError`. A failed union has its own mismatch, with branch tags inside `expected`; tag the union when it needs a specific error mapping.

Each tag can select a different error class and constructor signature: `invalidSeats` creates an `InvalidSeatsError`, while `invalidBooking` creates an `InputError`. Factories receive the complete mismatch, including the failing value and any path. Predicate exceptions propagate unchanged. For library argument checks, the same pattern can map tags to `TypeError` factories. For a web application, factories can construct its problem errors and its HTTP error boundary can serialize them as `application/problem+json`. Keep mismatch values in internal diagnostics rather than automatically exposing them in a response.

#### Classifying at a boundary

A container tag does not override tags on nested specs. If the same booking rules validate a server response, a failed seats check still carries `invalidSeats`. That identifies the failed rule, but the caller may want every malformed response classified as a response error.

Continue the booking example with an explicit factory, which takes precedence over tag-based and default factories:

```js
export class InvalidResponseError extends Error {
  constructor() {
    super('The server returned an invalid response.');
    this.name = 'InvalidResponseError';
    this.code = 'INVALID_RESPONSE';
  }
}

const responseSchema = spec({ booking }).tag('invalid-response');
export const assertResponse = input => assertValid(
  responseSchema,
  input,
  () => new InvalidResponseError(),
);
```

Every factory receives the complete mismatch. This factory ignores that argument and constructs an error with no input or cause. Receiving diagnostics does not automatically retain them in an error: attaching them as a cause or property, or capturing them in a stored closure, is the caller's choice. The earlier factories retain diagnostics as `cause` when that is useful. See [Sensitive values in errors](#sensitive-values-in-errors) when handling secrets.

For specs shared across requests, responses, and configuration, context-neutral tags such as `seat-count` can make reuse easier. This is an optional convention: context-specific tags and direct tag-to-error mappings remain useful when their meaning is consistent. A boundary factory classifies the error without changing the mismatch's tag. These helpers belong to the application module; they are not additional spekvet methods.

Test the resulting category for malformed nested data, rather than only checking that validation throws:

```js
import assert from 'node:assert/strict';

const malformedResponse = { booking: { seats: 0, reference: 'ABC' } };
assert.equal(responseSchema.diff(malformedResponse).tag, invalidSeats);
assert.throws(() => assertResponse(malformedResponse), error => {
  assert.ok(error instanceof InvalidResponseError);
  assert.equal(error.code, 'INVALID_RESPONSE');
  assert.equal(Object.hasOwn(error, 'input'), false);
  assert.equal(Object.hasOwn(error, 'cause'), false);
  return true;
});
```

The wrapper handles returned mismatches only. Exceptions thrown by predicates still propagate unchanged, including when an explicit error factory is supplied.

### Short names in schema modules

Use a local alias when a module is mostly schema declarations:

```js
import { spec as s } from 'spekvet';

const user = s({
  name: s.string.min(1),
  role: s.any('admin', 'member'),
});
```

### Reusable domain rules

Derive specialized rules from a common base:

```js
import { spec } from 'spekvet';

const integer = spec.number.and(Number.isSafeInteger);
const count = integer.min(0);
const port = integer.min(1).max(65535);

const server = spec({ host: spec.string.min(1), port });
const inventory = spec({ available: count, reserved: count });
```

Keep these definitions outside the functions that use them. The derived specs leave `integer` unchanged.

### Translating tagged errors

Keep validation rules independent of language by using symbols as message keys:

```js
import { spec } from 'spekvet';

const invalidAgeType = Symbol('invalid-age-type');
const underage = Symbol('underage');
const age = spec.number.tag(invalidAgeType).min(18).tag(underage);

const translations = {
  en: {
    [invalidAgeType]: 'Age must be a number.',
    [underage]: 'You must be at least 18.',
  },
  fr: {
    [invalidAgeType]: "L'âge doit être un nombre.",
    [underage]: 'Vous devez avoir au moins 18 ans.',
  },
};

const locale = 'fr';
const mismatch = age.diff(15);
translations[locale][mismatch.tag];
```

```text
'Vous devez avoir au moins 18 ans.'
```

The frontend chooses the locale and shares the same symbols between its specs and message catalogs. Tags retain their values rather than forcing messages to be strings. For backend-to-frontend JSON responses, map symbols to stable string error codes first: symbol identity does not cross JSON.

### Transforming after validation

Validate the incoming representation, then convert it explicitly into the representation your domain uses:

```js
import { spec } from 'spekvet';

const epochMilliseconds = spec.number.and(Number.isSafeInteger)
  .min(-8_640_000_000_000_000).max(8_640_000_000_000_000);
const eventInput = spec({
  name: spec.string.min(1),
  timestamp: epochMilliseconds,
});
const toTemporal = milliseconds =>
  Temporal.Instant.fromEpochMilliseconds(milliseconds);

function prepareEvent(input) {
  const event = eventInput.assert(input, 'Invalid event');
  return { ...event, timestamp: toTemporal(event.timestamp) };
}

const input = { name: 'created', timestamp: 0, source: 'import' };
const event = prepareEvent(input);
[event.timestamp.toString(), event.source, input.timestamp];
```

```text
['1970-01-01T00:00:00Z', 'import', 0]
```

This example requires a runtime with `Temporal`, or a polyfill imported as `Temporal`. The timestamp is an integer count of milliseconds since the Unix epoch, bounded to the range accepted by `Temporal.Instant.fromEpochMilliseconds`.

The spread preserves the other fields in a new object; the numeric timestamp is replaced with an instant. The original input stays unchanged. Validation and conversion remain separate steps with visible assumptions. For records with unchecked fields, see [Forwarding only checked fields](#forwarding-only-checked-fields).

### Collecting independent failures

For a batch import, keep one mismatch per invalid record rather than stopping the entire batch at its first invalid record:

```js
import { spec } from 'spekvet';

const record = spec({ name: spec.string.min(1) });

function findFailures(rows) {
  const failures = [];
  for (const [index, row] of rows.entries()) {
    const mismatch = record.diff(row);
    if (mismatch !== undefined) {
      failures.push({ index, mismatch });
    }
  }
  return failures;
}

findFailures([{ name: 'Ada' }, { name: '' }, { name: 42 }]);
```

```text
[
  { index: 1, mismatch: { kind: 'min', expected: 1, input: '', path: ['name'] } },
  { index: 2, mismatch: { kind: 'type', expected: 'string', input: 42, path: ['name'] } }
]
```

Each record is checked once and contributes only its first mismatch. Pass an array of rows whose failing values are safe to retain in diagnostics.

### Custom validation with nested diagnostics

Build a specialized validator when a data format falls outside the built-in shapes. This helper checks a repeating sequence of element specs while preserving each failure's kind, tag, and array position:

```js
import { spec, internals } from 'spekvet';

function arrayCycle(schema) {
  if (schema.length === 0) {
    return spec.array;
  }
  const elements = schema.map(spec);
  return new internals.Spec(input => {
    const mismatch = spec.array.diff(input);
    if (mismatch !== undefined) {
      return mismatch;
    }
    for (let index = 0; index < input.length; index++) {
      const mismatch = elements[index % elements.length].diff(input[index]);
      if (mismatch !== undefined) {
        return internals.prependPath(mismatch, index);
      }
    }
  });
}

const readings = spec({ values: arrayCycle([spec.string, spec.number]) });
readings.diff({ values: ['temperature', 18, 'humidity', 'high'] });
```

```text
{ kind: 'type', expected: 'finite number', input: 'high', path: ['values', 3] }
```

The custom spec composes with ordinary shapes and chain methods. This version accepts empty arrays and incomplete cycles; an empty pattern accepts any array. Require at least one complete pair and reject partial pairs by adding checks:

```js
const completePairs = arrayCycle([spec.string, spec.number])
  .min(2).and(values => values.length % 2 === 0);
completePairs.diff(['temperature', 18]);
```

```text
undefined
```

`internals` is an experimental extension surface without a compatibility guarantee. Keep helpers like this in application code so their format policies remain explicit.

## Security

Patterns for checking untrusted data with trusted specs. Each main pattern stands alone; its continuation snippets reuse the same setup. Spekvet retains values in diagnostics and runs synchronous checks; your application controls what reaches logs, downstream code, and expensive validation.

### Sensitive values in errors

A custom assertion message does not hide the asserted input. `.assert()` attaches the complete value to `error.input` and its mismatch to `error.cause`. Both are enumerable: a password can reach logs even when a different field failed.

Use `createAssertion` with a factory that returns a fixed error when the input contains secrets.

```js
import { createAssertion, spec } from 'spekvet';

const requireRegistration = createAssertion(
  { name: spec.string.min(1), password: spec.string.min(12).max(128) },
  () => new Error('Invalid registration'),
);

requireRegistration({ name: 'Ada', password: 'short' });
```

The error carries the fixed message. The factory receives the complete input and mismatch, so select any diagnostics you want to expose explicitly.

Check the password separately with `.diff()`, then assert only the fields that are acceptable in diagnostics:

```js
import { spec } from 'spekvet';

const password = spec.string
  .tag('Password must be a string')
  .min(12).max(128)
  .tag('Password must contain between 12 and 128 characters');

const registration = spec({
  name: spec.string.min(1),
  referralCode: spec.optional(spec.string.size(6)),
});

function prepareRegistration(request) {
  const mismatch = password.diff(request.password);
  if (mismatch !== undefined) {
    throw new Error(mismatch.tag);
  }

  const { name, referralCode } = registration.assert({
    name: request.name,
    referralCode: request.referralCode,
  }, 'Invalid registration');
  return { name, referralCode, ...saltedHash(request.password) };
}

prepareRegistration({ name: 'Ada', referralCode: 'FRIEND', password: 'short' });
```

```text
Error: Password must contain between 12 and 128 characters
```

The fixed tags distinguish a type failure from a length failure without including the password. The password error has no `input` or `cause`. The registration assertion receives only `name` and `referralCode`, so its errors cannot retain the password. Leaving password out of the spec alone would not protect it: it must also be absent from the asserted input. This example assumes those two fields are acceptable in diagnostics. `saltedHash` is an application-supplied synchronous function returning `{ salt, passwordHash }`; it is not defined here. If your hashing function returns a Promise, make `prepareRegistration` async and await the hash before spreading its result. The example is simplified: it checks password length, not password strength or breached-password hashes against HIBP.

The [custom errors recipe](#classifying-at-a-boundary) shows an optional boundary factory that ignores diagnostics and creates an error without input or cause. Factories may also use diagnostics when appropriate; receiving a mismatch does not automatically attach it to the returned error.

`.diff()` itself does not redact anything: its mismatch still contains the failing value. Do not attach or log the password mismatch, the original request, or a nested union's branch failures.

Predicates and getters can also throw their own errors; those exceptions propagate unchanged. Review that code for disclosure too. When returning validation feedback to clients, select approved message keys rather than sending raw mismatch objects.

### Forwarding only checked fields

Object specs allow extra fields, and `.assert()` returns the original input. Validating a profile does not remove an unexpected privilege flag. Select the fields you intend to send onward:

```js
import { spec } from 'spekvet';

const profile = spec({ name: spec.string.min(1) });

function readProfile(input) {
  if (profile.diff(input) !== undefined) {
    throw new Error('Invalid profile');
  }
  const { name } = input;
  return { name };
}

readProfile({ name: 'Ada', admin: true });
```

```text
{ name: 'Ada' }
```

The new record contains only the checked field. Authorization still belongs in application logic; a valid field does not establish permission to change it.

#### Checking for a plain object

When the boundary also requires a plain record, own fields, and no extra keys, express those policies separately:

```js
import { spec } from 'spekvet';

const plainObject = spec.object.and(value => {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
});
const profileRequest = plainObject
  .and({ name: spec.string.min(1) })
  .and(value => Object.hasOwn(value, 'name'))
  .and(value => Reflect.ownKeys(value).every(key => key === 'name'));

profileRequest.diff({ name: 'Ada', admin: true });
```

```text
{
  kind: 'predicate',
  expected: "value => Reflect.ownKeys(value).every(key => key === 'name')",
  input: { name: 'Ada', admin: true }
}
```

The prototype check accepts this realm's `Object.prototype` or a null prototype. The ownership check prevents inherited values from satisfying `name`; the key check rejects any other own key, including symbols and non-enumerable keys.

These are boundary policies, not sandboxing. Getters and proxy traps can execute during property reads, prototype inspection, or key enumeration. Use controlled data records at the boundary; a plain-object check alone does not establish that arbitrary ECMAScript objects are safe. Shape schemas themselves include inherited enumerable string keys and ignore symbol keys, so keep schemas application-owned.

### Bounding validation work

Enforce request-body limits in the server or proxy before parsing. Those limits bound payload size, not validation time or nesting depth.

#### Bounding work before a predicate

Put cheap bounds before the work they protect, including before element validation:

```js
import { spec } from 'spekvet';

const identifier = spec.string.max(64)
  .and(value => /^[a-z][a-z0-9_-]*$/i.test(value));
const identifiers = spec.array.max(2).and([identifier]);

identifiers.diff(['worker_1', 'worker_2', 'worker_3']);
```

```text
{
  kind: 'max',
  expected: 2,
  input: ['worker_1', 'worker_2', 'worker_3']
}
```

Here, the array bound runs before any element checks; each string's bound runs before its regex. `spec([identifier]).max(2)` would check elements first. Choose limits for your workload. A length limit does not make an arbitrary regex safe from excessive backtracking, and no bound supplies a timeout for a predicate.

#### Bounding recursive depth

`spec.lazy()` does not detect cycles or limit recursion. If your format has a maximum depth, construct a finite-depth schema instead:

```js
import { spec } from 'spekvet';

function nodeAtDepth(depth) {
  return spec({
    value: spec.string,
    children: depth === 0
      ? spec.array.size(0)
      : spec.array.max(20).and([nodeAtDepth(depth - 1)]),
  });
}

const tree = nodeAtDepth(3);
nodeAtDepth(0).diff({ value: 'leaf', children: [{ value: 'too deep', children: [] }] });
```

```text
{
  kind: 'size',
  expected: 0,
  input: [{ value: 'too deep', children: [] }],
  path: ['children']
}
```

`tree` allows at most three child levels and twenty children per non-leaf node. At the depth limit, children must be empty and are not traversed. Choose a small, nonnegative integer depth in application code; this constructor's argument is trusted configuration.

### Trusted, synchronous checks

Schemas, lazy resolvers, and predicates are application code. Do not construct specs from executable code supplied by a request. Spekvet does not sandbox checks or interrupt them with timeouts.

Async predicates and Promise-returning functions are unsupported. Validation neither awaits nor rejects a Promise; its truthiness incorrectly accepts input. This unsupported usage demonstrates the pitfall:

```js
import { spec } from 'spekvet';

spec(async () => false).diff('anything');
```

```text
undefined
```

Perform asynchronous checks explicitly in application code, await their result, and handle rejection there. `.diff()` reports mismatches; it does not catch exceptions from predicates or resolvers.

Inspired by [Clojure Spec](https://clojure.org/guides/spec) and [TigerStyle](https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/TIGER_STYLE.md).
