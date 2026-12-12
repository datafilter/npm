#  clia

Command line arguments parser. Similar to [command-line-args](https://www.npmjs.com/package/command-line-args), [getopts](https://www.npmjs.com/package/getopts) and [nopt](https://www.npmjs.com/package/nopt), but quite smaller with less files and jokes.

Like the other parsers, clia follows the same syntax conventions documented in [design docs](https://github.com/datafilter/npm/blob/main/packages/clia/notes.md) with [lots of tests/examples here](
https://github.com/datafilter/npm/tree/main/packages/clia/tests).


## usage

Example command line input:

```bash
node your-app.mjs hello -a -ab -d world
```

In `your-app.mjs` you get parsed command line arguments as follows:

```js
import parse from 'clia'

console.log(parse(process.argv.slice(2)))
```

The parsed result is:

```js
{
  plain: ['hello'],
  opt: { a: true, b: true, d: true },
  args: { d: ['world'] },
  arg: { d: 'world' }
}
```

## alias

Pass an array of long names as the second argument. The first character of each name is its short form. For example, put this in `your-app.mjs`:

```js
import parse from 'clia'

const { arg, args } = parse(process.argv.slice(2), ['output'])
console.log(arg.output)
console.log(args.output)
```

Running `node your-app.mjs --output json -o yaml` prints `json` and `['json', 'yaml']`. Both names expose the same values in input order. Inline assignments populate `arg` and `args`. Flag occurrences also populate `opt`.

If two distinct names claim the same initial, clia reports an alias error and parses those options independently. Other aliases remain available.

## edge cases

Argument strings are preserved, including empty strings, whitespace, and newlines. Invalid inputs are reported in the optional `errors` array, and valid arguments are still parsed.

The first standalone `--` ends option parsing and argument tagging. All subsequent arguments go to `plain`, including another `--`.

Inline assignments split at the first `=`. For example, `--store=` sets `arg.store` to an empty string. A missing key, as in `--=pet`, reports an error and skips the token.

## example

An example of where clia is used to parse command line arguments, with "autocomplete" _(`Cli option not found. Did you mean ___`)_ can be found [here](https://github.com/datafilter/npm/blob/main/packages/t3st/bin/parse.js)
