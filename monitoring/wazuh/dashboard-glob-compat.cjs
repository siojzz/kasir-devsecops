const assert = require('node:assert/strict')
const fs = require('node:fs')
const { createRequire } = require('node:module')
const os = require('node:os')
const path = require('node:path')
const { promisify } = require('node:util')

// Dashboard and bundled glob-all still use the glob 7 CommonJS API.
function installLegacyApi() {
  const { EventEmitter } = require('node:events')
  const modern = require('./dist/commonjs/index.min.js')

  class Glob extends EventEmitter {
    constructor(pattern, options, callback) {
      super()
      if (typeof options === 'function') {
        callback = options
        options = undefined
      }
      if (options?.sync) {
        this.found = modern.globSync(pattern, options)
        return
      }
      modern.glob(pattern, options).then((matches) => {
        this.found = matches
        for (const match of matches) this.emit('match', match)
        this.emit('end', matches)
        if (callback) callback(null, matches)
      }, (error) => {
        if (callback) callback(error)
        else this.emit('error', error)
      })
    }
  }

  function glob(pattern, options, callback) {
    if (options?.sync) return modern.globSync(pattern, options)
    return new Glob(pattern, options, callback)
  }
  module.exports = Object.assign(glob, modern, { glob, Glob })
}

async function updateGlob() {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-glob-'))
  try {
    fs.writeFileSync(path.join(fixture, 'receipt.csv'), '')
    fs.writeFileSync(path.join(fixture, 'ignored.json'), '')
    for (const root of ['.', 'plugins/reportsDashboards']) {
      const packageRoot = path.resolve(root, 'node_modules/glob')
      const manifest = path.join(packageRoot, 'package.json')
      const metadata = JSON.parse(fs.readFileSync(manifest, 'utf8'))
      const commonJs = metadata.exports['.'].require
      assert.equal(commonJs.default, './dist/commonjs/index.min.js')
      commonJs.default = './legacy.cjs'
      metadata.main = './legacy.cjs'
      fs.writeFileSync(manifest, JSON.stringify(metadata, null, 2) + '\n')
      fs.writeFileSync(path.join(packageRoot, 'legacy.cjs'), '(' + installLegacyApi.toString() + ')()\n')

      const load = createRequire(path.resolve(root, 'package.json'))
      const glob = load('glob')
      const options = { cwd: fixture }
      assert.deepEqual(glob.sync('*.csv', options), ['receipt.csv'])
      assert.deepEqual(await promisify(glob)('*.csv', options), ['receipt.csv'])
      assert.deepEqual(new glob.Glob('*.csv', { ...options, sync: true }).found, ['receipt.csv'])
      if (root === '.') {
        assert.deepEqual(load('glob-all').sync(['*', '!*.json'], options), ['receipt.csv'])
      }
    }
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true })
  }
}

updateGlob().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
