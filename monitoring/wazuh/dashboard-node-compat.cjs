const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

if (process.argv[2] === 'prepare-decoder') {
  const directory = path.resolve('node_modules/decode-uri-component')
  require('esbuild').buildSync({
    entryPoints: [path.join(directory, 'index.js')],
    outfile: path.join(directory, 'decoder.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
  })
  fs.writeFileSync(path.join(directory, 'require.cjs'), "module.exports = require('./decoder.cjs').default\n")
  const manifestPath = path.join(directory, 'package.json')
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  manifest.exports = { require: './require.cjs', ...manifest.exports }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  return
}

const dashboardRequire = require('node:module').createRequire(path.resolve('package.json'))
const cidrPath = dashboardRequire.resolve('ip-cidr')
let source = fs.readFileSync(cidrPath, 'utf8')
for (const [legacy, replacement] of [
  [
    'const address = createAddress(cidr);',
    `let address;
    try {
      address = createAddress(cidr);
    } catch (error) {
      if (!(error instanceof ipAddress.AddressError)) throw error;
      this._isValid = false;
      return;
    }`,
  ],
  ['address.isValid() && ', ''],
  ['address.bigInteger()', 'address.bigInt()'],
  ['.fromBigInteger(address)', '.fromBigInt(BigInt(address.toString()))'],
  ['.fromBigInteger(num)', '.fromBigInt(BigInt(num.toString()))'],
  [
    'address = new this.ipAddressType(address);',
    `try {
          address = new this.ipAddressType(address);
        } catch (error) {
          if (error instanceof ipAddress.AddressError) return false;
          throw error;
        }`,
  ],
]) {
  assert.ok(source.includes(legacy), `Expected ip-cidr expression is absent: ${legacy}`)
  source = source.replaceAll(legacy, replacement)
}
fs.writeFileSync(cidrPath, source)

for (const root of ['.', 'plugins/alertingDashboards', 'plugins/reportsDashboards']) {
  const load = require('node:module').createRequire(path.resolve(root, 'package.json'))
  assert.equal(load('decode-uri-component')('Halo%20Kasir'), 'Halo Kasir')
}
const CIDR = dashboardRequire('ip-cidr')
assert.equal(new CIDR('invalid').isValid(), false)
assert.deepEqual(new CIDR('192.0.2.0/30').toArray(), ['192.0.2.0', '192.0.2.1', '192.0.2.2', '192.0.2.3'])
assert.equal(new CIDR('192.0.2.0/30').contains('invalid'), false)
assert.equal(new CIDR('192.0.2.0/30').contains('2001:db8::1'), false)
assert.equal(new CIDR('2001:db8::/32').contains('2001:db8::1'), true)
for (const method of ['get', 'set', 'remove']) {
  assert.equal(typeof dashboardRequire('js-cookie')[method], 'function')
}

for (const plugin of ['reportsDashboards', 'wazuhCheckUpdates', 'wazuhCore']) {
  const load = require('node:module').createRequire(path.resolve('plugins', plugin, 'package.json'))
  const { v4, validate } = load('uuid')
  assert.ok(validate(v4()), `UUID generation failed for ${plugin}`)
}
