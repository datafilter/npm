import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, extname, join, resolve } from 'node:path'

const package_type = (directory) => {
    const manifest = join(directory, 'package.json')
    if (existsSync(manifest)) return JSON.parse(readFileSync(manifest, 'utf8')).type

    const parent = dirname(directory)
    if (parent !== directory) return package_type(parent)
}

export const import_esm = (file_path) => {
    const extension = extname(file_path)
    if (extension !== '.mjs' && (extension !== '.js' || package_type(dirname(file_path)) !== 'module')) {
        throw new Error('Expected an ES module. Use .mjs or set "type": "module" for .js files.')
    }
    return import(pathToFileURL(file_path).href)
}

export const jsmodule = (test_url_or_path, module_path) => {
    const test_path = test_url_or_path.startsWith('file:')
        ? fileURLToPath(test_url_or_path)
        : test_url_or_path
    return import_esm(resolve(dirname(test_path), module_path))
}
