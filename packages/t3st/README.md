
## What is it ?

A minimal javascript test framework.

* Concise output by default
* Command line interface with watch mode
* Integration with ci/cd pipelines
* < 50 kB

# How to use it

Create or navigate to a project directory using Node.js 22 or later.
```
mkdir my-project
cd my-project
npm init -y
```

Install `t3st` _(optional, but recommended)_
```
npm i -D t3st
```

Generate a test
```
npx t3st gen hello
```
The above command creates a test file `tests/hello.mjs` similar to this:
```javascript
export default async ({ test, throws, equal, check }) => {

    // import unit from './example.mjs'

    return [
        test("description", () => {
            equal(2, 1 + 1)
            check(1, 1 + 1, (a, b) => a + b == 3)
        })
        , throws("expects erros to be thrown", () => {
            throw 'uncomment this line to cause failing test'
        })
        , await test("async test has to be awaited.", async () => {
            equal({}, {})
        })]
}
```

Run the tests
 ```
npx t3st
 ```   

Use Node’s watch mode to rerun tests when loaded test files or their imports change
```
npx t3st -w
```

Edit `tests/hello.mjs` to see output for failing tests.

---

Add the noisy `-n` flag to get more output
```
npx t3st -n
```

View command line documentation via the terminal
```
npx t3st help
```

## Use with scripts / build servers:

`t3st` sets an exit code of `0` if all tests succeeded.

An exit code of `1` is set when:
* Any tests failed 
* No tests are found
* Unhandled promise rejections were detected.

To prevent writing output to the console, use the silent option `-s` or `--silent` (just the error code is set).

To specify a different directory than `$(pwd)/tests` use the `-d` or `--dir` option.


## How it works

`t3st` recursively imports ES module test files. Use `.mjs` or set `"type": "module"` in the nearest `package.json` for `.js` files. CommonJS test files are rejected.

Each test exports a default function, which is invoked with the framework validation functions as arguments.

Executed tests produce a collection of test results:
- Passing tests, objects with a single property: { description }
- Failing tests, objects with other additional properties, eg. { description, error, .. }

These results are used to build up a report to display for the user.

## Development / Future work

After cloning the repository run `npm ci` _(to install dependency `clia`)_, then run `npm test` to test t3st.

Stand alone tests aren't supported _(yet?)_, a good alternative is [here](https://github.com/tapjs/node-tap)

Keeping the test framework small, yet feature rich-enough is a balancing act between scope-creep and simplicity.

If you miss a feature that you really need or find a bug, please reach out / send a PR.


