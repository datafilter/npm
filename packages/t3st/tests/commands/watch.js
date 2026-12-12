import parse from '../../bin/parse.js'
import { watch_args } from '../../bin/commands/watch.js'

export default ({ test, equal }) => [
    test('watch forwards directory and filter values as individual arguments', () => {
        const conf = parse(['watch', '--dir', 'tests & examples', '-f', 'first test.js', '*.mjs', '-n'])
        const [node_option, _cli, ...args] = watch_args(conf)
        equal(node_option, '--watch')
        equal(args, ['--watch_mode=true', '--dir=tests & examples', '--filter=first test.js', '--filter=*.mjs', '--noisy'])
    })
]
