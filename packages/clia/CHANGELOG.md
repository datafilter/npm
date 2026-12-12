### 2026.12.13

* Point the README example at t3st in the shared repository.

### 2026.12.12

* Use native ESM with a default export. Requires Node.js 22 or newer.
* End option parsing and argument tagging at `--` and preserve empty strings, whitespace, and multiline values.
* Report missing assignment keys and conflicting aliases. Merge unambiguous aliases in input order and accept special property names.

### 2024.6.1

* Make invalid arguments error message more direct 

### 2020.8.11

* Set errors in optional property instead of throwing
* Save entire RHS of key-value = symbol
* Reject 'prototype' argument/options

### 2020.8.10

* Ignore empty or non-string inputs
* Trim spaces around inputs

### 2020.8.9

* Remove unhandled kind throw
* Improve error for unexpected input

### 2020.8.8

* Throw on __proto__ argument even after `--`

### 2020.8.7

* Optional alias to options and arguments
* Save first tagged argument in arg property
* Save all key value arguments in args property
* Save all untagged arguments in plain property

### 2020.8.6

* `--` marks all subsequent inputs as arguments

### 2020.8.5

* Allow single `-` character as argument
* Allow `$` character as option
