import { test } from 'node:test'
import { deepStrictEqual } from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

test('parses arguments passed to a Node process', () => {
    const script = `import parse from ${JSON.stringify(new URL('../index.js', import.meta.url).href)}
console.log(JSON.stringify(parse(process.argv.slice(1))))`
    const output = execFileSync(process.execPath, [
        '--input-type=module', '-e', script, '--', 'run', '-o', 'json', '', '--', '-x', ' ', '--=value'
    ], { encoding: 'utf8' })

    deepStrictEqual(JSON.parse(output), {
        plain: ['run', '-x', ' ', '--=value'],
        opt: { o: true },
        arg: { o: 'json' },
        args: { o: ['json', ''] }
    })
})
