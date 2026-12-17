# spekvet

Spekvet checks runtime contracts in ECMAScript. Combine types, shapes, and predicates to express rules such as `used <= capacity` and check them at the boundary where your code relies on them.

```sh
npm install spekvet
```

## Quick start

```js
import { createAssertion, spec } from 'spekvet';

const count = spec.number.and(Number.isSafeInteger).min(0);
const capacity = spec({ capacity: count, used: count })
  .and(({ capacity, used }) => used <= capacity);

capacity.assert({ capacity: 10, used: 3 }); // Returns the original input
capacity.diff({ capacity: 10, used: 12 }); // Returns a mismatch

const assertCapacity = createAssertion(
  capacity,
  () => new RangeError('Invalid capacity state'),
);
assertCapacity({ capacity: 10, used: 12 }); // Throws the RangeError
```

Use `.assert()` to enforce a contract with Spekvet’s default error. Use `.diff()` when your code needs to handle rejection. It returns `undefined` on success. Use `createAssertion()` when your application defines the error.

**Keep predicates synchronous.** A Promise is truthy, so a predicate that returns one accepts the input even if it resolves to `false`. Await asynchronous checks in application code.

## Documentation

- [Tour](./guide.md#tour) for the public API, composition, and diagnostics.
- [Recipes](./guide.md#recipes) for reusable rules, custom errors, and transformations after validation.
- [Security](./guide.md#security) for handling sensitive values and limiting validation work.

Inspired by [Clojure Spec](https://clojure.org/guides/spec) and [TigerStyle](https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/TIGER_STYLE.md).
