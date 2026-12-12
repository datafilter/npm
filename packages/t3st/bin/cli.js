#!/usr/bin/env node
import path from 'node:path'
import { readFileSync } from 'node:fs'
import parse from './parse.js'
import watch_header from './commands/watch_msg.js'

;(async () => {
    const conf = parse(process.argv.slice(2))

    const nop = () => { }
    const display = !conf.opt.silent && console || {
        log: nop,
        time: nop,
        timeEnd: nop,
        clear: nop
    }

    if (conf.errors) {
        display.log('Invalid t3st input')
        display.log('-'.repeat(18))
        conf.errors.forEach(e => display.log(e))
        display.log(`\nSee 't3st help'`)
        process.exitCode = 1
        return
    }

    if (conf.opt.version) {
        const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
        console.log(pkg.version)
        return
    }

    conf.opt.clear && display.clear()

    if (conf.arg.watch_mode) {
        console.log(watch_header)
        console.log('-'.repeat(watch_header.length))
    }

    if (conf.command.test) {

        const { default: test } = await import('./commands/test.js')

        const target_dir = conf.arg.dir || 'tests'
        const noisy = conf.opt.noisy || false
        const filters = conf.args.filter || ['.mjs', '.js']

        await test(display, target_dir, noisy, conf.opt.silent, filters)
    }
    else if (conf.command.watch) {
        const { default: watch } = await import('./commands/watch.js')
        watch(conf)
    }
    else if (conf.command.help) {
        const { default: help } = await import('./commands/help.js')
        help(conf.arg.help)
    }
    else if (conf.command.gen) {
        const { default: gen } = await import('./commands/gen.js')
        gen(display, conf.arg.gen || conf.arg.ref, conf.opt.ref)
    }
    else if (conf.command.x) {
        const cli_path = path.join('bin','cli.js')
        console.log(`nodemon -q -x "node ${cli_path} -c --watch_mode=true"`)
    }

})()

// TODO, don't recursively walk dir if any have package.json, stop going down that path.
// for example
// projects         <- here, stop
// |
// | - zest         <- t3st zest/tests
// |   | - tests    <- t3st zest/tests
// |   | - stuff
// | - other
// |   | - tests
// |   | - stuff