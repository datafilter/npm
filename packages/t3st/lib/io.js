import fs from 'node:fs'
import path from 'node:path'

const walk_dir = (dir) => {
    const sub_paths = fs.statSync(dir).isFile()
        ? []
        : fs.readdirSync(dir).map(sub_path => path.join(dir, sub_path))
    const descendants = sub_paths.flatMap(c => walk_dir(c))
    return descendants.length ? descendants : [dir]
}

const flagExitError = () => process.exitCode = 1

export { walk_dir, flagExitError }