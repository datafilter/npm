const parse = (token) => {

    if (token.startsWith('--')) {
        if (token === '--')
            return { arg: '--' }

        const option = token.slice(2)

        const equals = option.indexOf('=')

        if (equals === 0)
            return { error: `Missing assignment key: ${token}` }
        if (equals > 0)
            return { kv: { k: option.slice(0, equals), v: option.slice(equals + 1) } }

        return { opt: [option] }
    }

    if (token.startsWith('-') && token.length > 1) {
        const options = token.slice(1).split('')
        return { opt: options }
    }

    return { arg: token }
}

const combine_input = (inputs, errors, short_names) =>
    inputs.reduce((acc, next) => {
        const { opt, arg, kv, error } = acc.skip ? { arg: next } : parse(next)

        if (opt) {
            for (const name of opt) acc.opt[short_names.get(name) ?? name] = true
            if (opt.length === 1) acc.tag = short_names.get(opt[0]) ?? opt[0]
        }
        if (arg !== undefined) {
            if (arg === '--' && !acc.skip) {
                acc.skip = true
                acc.tag = undefined
            } else if (acc.tag) {
                (acc.args[acc.tag] ??= []).push(arg)
            } else acc.plain.push(arg)
        }
        if (kv) {
            const key = short_names.get(kv.k) ?? kv.k
            acc.args[key] ??= []
            acc.args[key].push(kv.v)
        }
        if (error) errors.push(error)

        return acc
    }, {
        tag: undefined,
        skip: false,
        opt: Object.create(null),
        args: Object.create(null),
        plain: []
    })

const resolve_aliases = (aliases, errors) => {
    const long_names = new Map()
    const conflicts = new Set()

    for (const name of aliases) {
        if (name.length === 1) continue
        const short = name[0]
        if (conflicts.has(short)) continue
        if (long_names.has(short) && long_names.get(short) !== name) {
            errors.push(`Conflicting aliases for -${short}`)
            long_names.delete(short)
            conflicts.add(short)
        } else long_names.set(short, name)
    }
    return long_names
}

const expand_aliases = (parsed, long_names) => Object.fromEntries(
    Object.entries(parsed).flatMap(([key, value]) => long_names.has(key)
        ? [[key, value], [long_names.get(key), value]]
        : [[key, value]])
)

const first_arg = (args) => Object.fromEntries(
    Object.entries(args).map(([key, [value]]) => [key, value])
)

const validate_input = (args, alias) => {

    if (!Array.isArray(args) || !Array.isArray(alias))
        return { errors: [`Expected input to be array(s). Eg clia(process.argv.slice(2),['alias','names'])`] }

    const valid_strings = (input) => input
        .filter(a => typeof a === 'string')

    const valid_args = valid_strings(args)
    const valid_alias = valid_strings(alias).map(s => s.trim()).filter(Boolean)

    const error_message = (inputs) => `One or more ${inputs} were excluded from parsing. Inputs should be ${inputs === 'aliases' ? 'non-empty ' : ''}strings.`

    const errors = [
        valid_args.length < args.length ? error_message('args') : '',
        valid_alias.length < alias.length ? error_message('aliases') : '']
        .filter(e => e.length)

    return { valid_args, valid_alias, errors }
}

export default (args = [], alias = []) => {

    const { valid_args = [], valid_alias = [], errors = [] } = validate_input(args, alias)

    const long_names = resolve_aliases(valid_alias, errors)
    const short_names = new Map(Array.from(long_names, ([short, long]) => [long, short]))
    const parsed = combine_input(valid_args, errors, short_names)
    const args_with_alias = expand_aliases(parsed.args, long_names)

    return {
        arg: first_arg(args_with_alias),
        args: args_with_alias,
        opt: expand_aliases(parsed.opt, long_names),
        plain: parsed.plain,
        ...(errors.length ? { errors } : {})
    }
}
