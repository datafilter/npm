import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const temp = mkdtempSync(join(tmpdir(), 'spekvet-package-'))
const npm = process.env.npm_execpath

try {
    const packed = execFileSync(process.execPath, [
        npm, 'pack', '--workspace=spekvet', '--pack-destination', temp,
        '--offline', '--ignore-scripts', '--json',
    ], { encoding: 'utf8' })
    const [pack] = JSON.parse(packed)

    assert.deepEqual(pack.files.map(file => file.path).sort(), [
        'README.md', 'guide.md', 'package.json', 'spec.js',
    ])

    execFileSync(process.execPath, [
        npm, 'install', '--offline', '--ignore-scripts', '--no-audit',
        '--no-fund', '--no-package-lock', join(temp, pack.filename),
    ], { cwd: temp, stdio: 'inherit' })

    execFileSync(process.execPath, ['--input-type=module', '--eval', `
        import assert from 'node:assert/strict'
        import { createAssertion, spec } from 'spekvet'

        const booking = spec({ seats: spec.number.min(1) })
        const valid = { seats: 2 }
        const invalid = { seats: 0 }

        assert.equal(booking.assert(valid), valid)
        assert.deepEqual(booking.diff(invalid), {
            kind: 'min', expected: 1, input: 0, path: ['seats'],
        })

        const error = new RangeError('Invalid booking')
        const assertBooking = createAssertion(booking, () => error)
        assert.equal(assertBooking(valid), valid)
        assert.throws(() => assertBooking(invalid), thrown => thrown === error)
    `], { cwd: temp, stdio: 'inherit' })
} finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
}
