const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

if (process.argv[2] === 'prepare-packages') {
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

  const legacyUuid = path.resolve('uuid-legacy')
  fs.cpSync(path.resolve('node_modules/uuid'), legacyUuid, { recursive: true })
  const uuidManifestPath = path.join(legacyUuid, 'package.json')
  const uuidManifest = JSON.parse(fs.readFileSync(uuidManifestPath, 'utf8'))
  const entry = uuidManifest.exports['.'].node.require
  fs.writeFileSync(path.join(legacyUuid, 'legacy.cjs'), `const uuid = require(${JSON.stringify(entry)})
module.exports = Object.assign(uuid.v4, uuid)
`)
  uuidManifest.exports['.'].node.require = './legacy.cjs'
  for (const version of ['v1', 'v4']) {
    fs.writeFileSync(path.join(legacyUuid, `${version}.cjs`), `module.exports = require('./legacy.cjs').${version}\n`)
    uuidManifest.exports[`./${version}`] = `./${version}.cjs`
  }
  fs.writeFileSync(uuidManifestPath, JSON.stringify(uuidManifest, null, 2) + '\n')
  return
}

const dashboardRequire = require('node:module').createRequire(path.resolve('package.json'))
if (fs.existsSync('node_modules/ip-cidr')) {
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
}

for (const root of ['.', 'plugins/alertingDashboards', 'plugins/reportsDashboards']) {
  const load = require('node:module').createRequire(path.resolve(root, 'package.json'))
  assert.equal(load('decode-uri-component')('Halo%20Kasir'), 'Halo Kasir')
}
if (fs.existsSync('node_modules/ip-cidr')) {
  const CIDR = dashboardRequire('ip-cidr')
  assert.equal(new CIDR('invalid').isValid(), false)
  assert.deepEqual(new CIDR('192.0.2.0/30').toArray(), ['192.0.2.0', '192.0.2.1', '192.0.2.2', '192.0.2.3'])
  assert.equal(new CIDR('192.0.2.0/30').contains('invalid'), false)
  assert.equal(new CIDR('192.0.2.0/30').contains('2001:db8::1'), false)
  assert.equal(new CIDR('2001:db8::/32').contains('2001:db8::1'), true)
}
for (const method of ['get', 'set', 'remove']) {
  assert.equal(typeof dashboardRequire('js-cookie')[method], 'function')
}

for (const directory of [
  '.', 'node_modules/@elastic/charts', 'node_modules/@elastic/eui',
  'node_modules/aws-sdk', 'node_modules/node-jose',
  'plugins/reportsDashboards', 'plugins/wazuhCheckUpdates', 'plugins/wazuhCore',
]) {
  const load = require('node:module').createRequire(path.resolve(directory, 'package.json'))
  const { v4, validate } = load('uuid')
  assert.ok(validate(v4()), `UUID generation failed for ${directory}`)
}
for (const directory of ['.', 'node_modules/@elastic/charts']) {
  const load = require('node:module').createRequire(path.resolve(directory, 'package.json'))
  const uuid = load('uuid')
  assert.ok(uuid.validate(uuid()))
  assert.ok(uuid.validate(load('uuid/v4')()))
}

for (const [file, input] of [
  ['plugins/reportsDashboards/server/routes/utils/dataReportHelpers.js', 'dataset[0]'],
  ['plugins/wazuh/server/controllers/wazuh-api.js', 'itemsArray'],
]) {
  const original = fs.readFileSync(file, 'utf8')
  const previous = `_json2Csv.default.json2csvAsync(${input}, options)`
  if (original.includes(previous)) {
    const updated = `Promise.resolve().then(() => _json2Csv.default.json2csv(${input}, options))`
    fs.writeFileSync(file, original.replace(previous, updated))
  } else {
    assert.ok(original.includes(`(0, _json2Csv.json2csv)(${input}, options)`),
      `Expected CSV export call is absent from ${file}`)
  }
  const load = require('node:module').createRequire(path.resolve(file))
  const csv = load('json-2-csv').json2csv([{ user: { name: 'Ayu' }, status: 'ok' }], {
    delimiter: { field: ';', eol: '\n' },
    keys: [{ field: 'user.name', title: 'Nama' }, { field: 'status', title: 'Status' }],
  })
  assert.equal(csv, 'Nama;Status\nAyu;ok')
}

async function verifyArchive() {
  const tar = dashboardRequire('tar')
  const testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wazuh-dashboard-tar-'))
  try {
    const archive = path.join(testDirectory, 'smoke.tar')
    const destination = path.join(testDirectory, 'extracted')
    fs.mkdirSync(destination)
    fs.writeFileSync(path.join(testDirectory, 'fixture.txt'), 'Dashboard archive smoke test')
    await tar.create({ cwd: testDirectory, file: archive }, ['fixture.txt'])
    assert.equal(typeof tar.list, 'function')
    await tar.extract({ cwd: destination, file: archive })
    assert.equal(fs.readFileSync(path.join(destination, 'fixture.txt'), 'utf8'), 'Dashboard archive smoke test')
  } finally {
    fs.rmSync(testDirectory, { recursive: true, force: true })
  }
}

verifyArchive().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
