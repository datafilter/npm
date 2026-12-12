import fs from 'node:fs'
import path from 'node:path'
import { run } from '../../index.js'
import { flagExitError } from '../../lib/io.js'

export default async (display, target_dir, noisy, silent, filter_patterns) => {

    display.time('elapsed')

    const test_dir = path.resolve(target_dir)

    const run_dir = fs.existsSync(path.join(test_dir, 'package.json'))
        ? path.join(test_dir, 'tests')
        : test_dir

    const test_msg = `testing ${run_dir} (${filter_patterns.join(' ')})`
    display.log(test_msg)
    display.log('-'.repeat(test_msg.length))

    const file_match = filter => filter.startsWith('.')
        ? file => file.endsWith(filter)
        : file => file.includes(filter)

    const filters = filter_patterns.map(p => file_match(p))

    if (fs.existsSync(run_dir)) {
        await run({
            test_dir: run_dir,
            file_filter: file => filters.find(f => f(file)),
            noisy,
            silent
        })
    } else {
        flagExitError()
        display.log('Directory does not exist ' + run_dir)
    }

    display.timeEnd('elapsed')
}