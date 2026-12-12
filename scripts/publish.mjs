import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const [before, head = 'HEAD', mode] = process.argv.slice(2)
const changed = before && !/^0+$/.test(before)
    ? execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', before, head, '--'], { encoding: 'utf8' }).split('\0')
    : null

const workspaces = readdirSync('packages', { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(`packages/${entry.name}/package.json`))
    .map(entry => {
        const directory = `packages/${entry.name}`
        const manifest = JSON.parse(readFileSync(`${directory}/package.json`, 'utf8'))
        return { directory, ...manifest }
    })
const by_name = new Map(workspaces.map(pkg => [pkg.name, pkg]))
const affected = workspaces.filter(pkg => !pkg.private
    && (!changed || changed.some(file => file.startsWith(`${pkg.directory}/`))))
const pending = new Set(affected)
const ordered = []

while (pending.size) {
    const next = [...pending].find(pkg =>
        Object.keys(pkg.dependencies ?? {}).every(name => !pending.has(by_name.get(name))))
    if (!next) throw new Error('Affected workspaces have a circular dependency.')
    ordered.push(next)
    pending.delete(next)
}

const is_published = async (pkg) => {
    const url = `https://registry.npmjs.org/${encodeURIComponent(pkg.name)}/${encodeURIComponent(pkg.version)}`
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
    if (response.status === 404) return false
    if (!response.ok) throw new Error(`Could not check ${pkg.name}@${pkg.version}: npm returned ${response.status}`)
    return true
}

for (const pkg of ordered) {
    const release = `${pkg.name}@${pkg.version}`
    if (mode === '--dry-run') {
        console.log(release)
        continue
    }
    if (await is_published(pkg)) {
        console.log(`Already published: ${release}`)
        continue
    }

    for (const [name, range] of Object.entries(pkg.dependencies ?? {})) {
        const dependency = by_name.get(name)
        if (!dependency || affected.includes(dependency)) continue

        try {
            execFileSync('npm', ['view', `${name}@${range}`, 'version', '--json', '--prefer-online'], { stdio: 'pipe' })
        } catch (error) {
            throw new Error(`Could not verify the registry dependency ${name}@${range} for ${release}. Publish it first.`, { cause: error })
        }
    }

    console.log(`Publishing ${release}`)
    try {
        execFileSync('npm', ['publish', '--workspace', pkg.name, '--access', 'public'], { stdio: 'inherit' })
    } catch (error) {
        if (!await is_published(pkg)) throw error
        console.log(`Published concurrently: ${release}`)
    }
}
