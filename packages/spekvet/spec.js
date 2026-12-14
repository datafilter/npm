const typeOf = value => {
  if (value === null) {
    return 'null'
  }
  if (Array.isArray(value)) {
    return 'array'
  }
  return typeof value
}

const measure = input => {
  switch (typeOf(input)) {
    case 'number':
    case 'bigint':
      return input
    case 'string':
    case 'array':
      return input.length
    case 'object':
      return Object.keys(input).length
    default:
      return NaN
  }
}

const expect = (kind, expected, isValid) => input => {
  if (!isValid(input)) {
    return { kind, expected, input }
  }
}

const checks = {
  literal: expected => expect(
    'literal',
    expected,
    Number.isNaN(expected) ? Number.isNaN : input => input === expected
  ),
  type: type => expect(
    'type',
    type === 'number' ? 'finite number' : type,
    input => typeOf(input) === type && (type !== 'number' || Number.isFinite(input))
  ),
  predicate: isValid => expect('predicate', String(isValid), isValid),
  defined: expect('defined', 'defined', input => input !== undefined),
  min: min => expect('min', min, input => min <= measure(input)),
  max: max => expect('max', max, input => measure(input) <= max),
  size: expected => expect('size', expected, input => measure(input) === expected),
  any: specs => input => {
    const mismatches = []
    for (const spec of specs) {
      const mismatch = spec.diff(input)
      if (mismatch === undefined) {
        return
      }
      mismatches.push(mismatch)
    }
    return { kind: 'any', expected: mismatches, input }
  },
}

class Spec {
  constructor(check, priorSpec, label) {
    this.check = check
    this.priorSpec = priorSpec
    this.label = label
  }
  diff(input, fallbackTag) {
    const mismatch = this.priorSpec?.diff(input) ?? this.check(input)
    if (mismatch === undefined) {
      return
    }
    if (this.label !== undefined && mismatch.tag === undefined) {
      return { ...mismatch, tag: this.label }
    }
    if (mismatch.tag === undefined && fallbackTag !== undefined) {
      return { ...mismatch, tag: fallbackTag }
    }
    return mismatch
  }
  assert(input, message) {
    const mismatch = this.diff(input)
    if (mismatch) {
      const error = new Error(message ?? 'Assertion failed')
      error.code = 'spekvet.assert'
      error.cause = mismatch
      error.input = input
      throw error
    }
    return input
  }
  tag(tag) {
    return new Spec(this.check, this.priorSpec, tag)
  }
  and(schema) {
    const chained = spec(schema)
    const priorSpec = chained.priorSpec ? this.and(chained.priorSpec) : this
    return new Spec(chained.check, priorSpec, chained.label)
  }
  min(min) {
    return new Spec(checks.min(min), this)
  }
  max(max) {
    return new Spec(checks.max(max), this)
  }
  size(expected) {
    return new Spec(checks.size(expected), this)
  }
}

const typeSpecs = Object.fromEntries(
  ['string', 'number', 'bigint', 'boolean', 'symbol', 'null', 'undefined', 'object', 'array', 'function']
    .map(type => [type, new Spec(checks.type(type))]))

const prependPath = (mismatch, segment) => ({
  ...mismatch,
  path: mismatch.path ? [segment, ...mismatch.path] : [segment]
})

const shapes = {
  object: schema => {
    const specs = Object.create(null)
    for (const key in schema) {
      specs[key] = spec(schema[key])
    }
    const entries = Object.entries(specs)
    const check = input => {
      let mismatch = typeSpecs.object.diff(input)
      if (mismatch) {
        return mismatch
      }
      for (const [key, field] of entries) {
        mismatch = field.diff(input[key])
        if (mismatch) {
          return prependPath(mismatch, key)
        }
      }
    }
    return new Spec(check)
  },
  array: schema => {
    const elementSpec = spec(schema)
    const check = input => {
      let mismatch = typeSpecs.array.diff(input)
      if (mismatch) {
        return mismatch
      }
      for (let i = 0; i < input.length; i++) {
        mismatch = elementSpec.diff(input[i])
        if (mismatch) {
          return prependPath(mismatch, i)
        }
      }
    }
    return new Spec(check)
  },
  tuple: schema => {
    const specs = Array.from(schema, spec)
    const sizedArray = typeSpecs.array.size(specs.length)
    const check = input => {
      let mismatch = sizedArray.diff(input)
      if (mismatch) {
        return mismatch
      }
      for (let i = 0; i < specs.length; i++) {
        mismatch = specs[i].diff(input[i])
        if (mismatch) {
          return prependPath(mismatch, i)
        }
      }
    }
    return new Spec(check)
  },
}

const spec = schema => {
  if (schema instanceof Spec) {
    return schema
  }
  switch (typeOf(schema)) {
    case 'array':
      if (schema.length === 0) {
        return typeSpecs.array
      }
      if (schema.length === 1) {
        return shapes.array(schema[0])
      }
      return shapes.tuple(schema)
    case 'object':
      return shapes.object(schema)
    case 'function':
      return new Spec(checks.predicate(schema))
    case 'null':
      return api.literal(null)
    case 'undefined':
      throw new TypeError(
        `Unsupported [undefined] while parsing schema.
This is likely caused by a typo (e.g. spec.sting) or an uninitialized reference.
Use spec.undefined to match undefined.`)
    default:
      return api.literal(schema)
  }
}

const api = {
  ...typeSpecs,
  defined: new Spec(checks.defined),
  literal: value => new Spec(checks.literal(value)),
  min: min => new Spec(checks.min(min)),
  max: max => new Spec(checks.max(max)),
  size: expected => new Spec(checks.size(expected)),
  any: (...schemas) => {
    if (!schemas.length) {
      throw new TypeError('spec.any requires at least one schema.')
    }
    const specs = schemas.map(spec)
    return new Spec(checks.any(specs))
  },
  optional: schema => api.any(typeSpecs.undefined, schema),
  nullable: schema => api.any(null, schema),
  lazy: resolve => {
    if (typeof resolve !== 'function') {
      throw new TypeError('spec.lazy requires a function.')
    }
    let cached
    return new Spec(input => {
      cached ??= spec(resolve())
      return cached.diff(input)
    })
  },
}

Object.assign(spec, api)

function createAssertion(schema, toError) {
  if (typeof toError !== 'function') {
    throw new TypeError('createAssertion requires a toError function.')
  }

  const compiled = spec(schema)
  return (input, message) => {
    const mismatch = compiled.diff(input)
    if (mismatch !== undefined) {
      throw toError({ mismatch, input, message: message ?? 'Assertion failed' })
    }
    return input
  }
}

const internals = {
  typeOf,
  measure,
  expect,
  checks,
  Spec,
  typeSpecs,
  prependPath,
  shapes,
  api,
}

export {
  spec,
  createAssertion,
  internals
}
