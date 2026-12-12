
import fs from 'node:fs'
import path from 'node:path'

const usage = `Required name.
Usage: npx t3st gen <test filename>
       npx t3st gen --ref <target filename>

       Without --ref option, only a test file is created, in the /tests directory.
       With the --ref option, a file, and a test file is created.
       
       If the filename has no extension it is appended with .mjs
`

// todo instead of text use test that is part of t3st tests.
// eg, demo.mjs

const source_test = `<<replace>>

export default async ({ test, throws, equal, check, jsmodule }) => {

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
}`

const source_new = `export default () => true
`

export default (display, filename, is_ref = false) => {

    if (!filename) {
        display.log(usage)
        process.exitCode = 1
        return
    }

    const filename_with_ext = filename.includes('.') ? filename : filename + '.mjs'
    // regex: remove leading / and \ slashes
    const file_path = path.normalize(filename_with_ext).replace(/^\/+/g, '').replace(/^\\+/g, '')

    const test_path = path.join(`tests`, file_path)

    const create_file = (file, contents) => {
        if (fs.existsSync(file)) {
            display.log(`File ${file} already exists.`)
        } else {
            fs.writeFileSync(file, contents)
            display.log(`Created ${file}`)
        }
    }

    const absolute_path = file_path.replace(/\\/g, '/')

    const root_path = '../' +
        absolute_path.split('')
            .filter(c => c == `/` || c == `\\`)
            .map(_ => '../')
            .join('')

    const import_path = root_path + absolute_path

    const test_content = is_ref
        ? source_test.replace(`<<replace>>`,
            `import unit from ${JSON.stringify(import_path)}`)
        : source_test.replace(`<<replace>>`, `// import unit from './example.mjs'`)

    fs.mkdirSync(path.dirname(test_path), { recursive: true });
    create_file(test_path, test_content)

    if (is_ref) {
        fs.mkdirSync(path.dirname(file_path), { recursive: true });
        create_file(file_path, source_new)
    }

    // todo external tests.
    // delete with:
    // fs.unlinkSync(test_path)
    // if (is_ref) { fs.unlinkSync(file_path) }

}