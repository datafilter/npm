import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../cli.js', import.meta.url))

export const watch_args = (conf) => [
    '--watch',
    cli,
    '--watch_mode=true',
    ...(conf.arg.dir ? [`--dir=${conf.arg.dir}`] : []),
    ...(conf.args.filter ?? []).map(filter => `--filter=${filter}`),
    ...['clear', 'noisy', 'silent'].filter(flag => conf.opt[flag]).map(flag => `--${flag}`)
]

export default (conf) => {
    const child = spawn(process.execPath, watch_args(conf), { stdio: 'inherit' })
    child.on('error', error => {
        console.error(error.message)
        process.exitCode = 1
    })
    child.on('exit', code => {
        if (code !== null) process.exitCode = code
    })
}
