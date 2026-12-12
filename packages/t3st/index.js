import * as validation from './lib/validation.js'
import * as io from './lib/io.js'
import create_runner from './lib/run.js'

export { test, throws, equal, check } from './lib/validation.js'
export const run = create_runner(validation, io)
