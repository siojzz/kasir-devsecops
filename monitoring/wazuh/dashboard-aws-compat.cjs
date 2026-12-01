const assert = require('node:assert/strict')
const { once } = require('node:events')
const fs = require('node:fs')
const http = require('node:http')
const { createRequire } = require('node:module')
const path = require('node:path')
const load = createRequire(path.resolve('package.json'))
const fixture = '/tmp/dashboard-encryption-test'

function cryptography() {
  const { CryptographyService } = load('./src/plugins/data_source/server/cryptography_service')
  return new CryptographyService(console).setup({ encryption: {
    wrappingKeyName: 'test-key',
    wrappingKeyNamespace: 'test-namespace',
    wrappingKey: Buffer.alloc(32, 12),
  } })
}

async function verifyConnector(directory) {
  const Host = load('elasticsearch/src/lib/host')
  const Connector = load(`./${directory}/http_aws_es/connector`)
  const server = http.createServer(async (req, res) => {
    try {
      assert.deepEqual(new URLSearchParams(req.url.split('?')[1]).getAll('q'), ['a b', '+'])
      assert.equal(req.url.split('?')[0], '/_search')
      assert.equal(req.headers.auth, undefined)
      assert.equal(req.headers['x-amz-security-token'], 'test-token')
      assert.match(req.headers.authorization, /^AWS4-HMAC-SHA256 Credential=test-key\/[0-9]+\/us-east-1\/aoss\/aws4_request,/)
      let body = ''
      for await (const chunk of req) body += chunk
      assert.equal(body, '{"size":1}')
      res.end('{"ok":true}')
    } catch (error) {
      res.statusCode = 500
      res.end(error.message)
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const host = new Host(`http://127.0.0.1:${server.address().port}`)
    const connector = new Connector(host, {})
    const [status, body] = await new Promise((resolve, reject) => {
      connector.request({
        method: 'POST',
        path: '/_search',
        query: { q: ['a b', '+'] },
        body: '{"size":1}',
        headers: {
          auth: {
            region: 'us-east-1',
            service: 'aoss',
            credentials: { accessKeyId: 'test-key', secretAccessKey: 'test-secret', sessionToken: 'test-token' },
          },
        },
      }, (error, response, code) => error ? reject(error) : resolve([code, response]))
    })
    assert.equal(status, 200, body)
    assert.equal(body, '{"ok":true}')
  } finally {
    server.closeAllConnections()
    server.close()
  }
}

const directory = 'src/plugins/data_source/server/legacy'
const plaintext = 'sample datasource credential'
const context = { endpoint: 'https://example.invalid' }
async function prepareOrVerify() {
  if (process.argv[2] === 'prepare-ciphertext') {
    fs.writeFileSync(fixture, await cryptography().encryptAndEncode(plaintext, context))
    return
  }

  const entry = `${directory}/configure_legacy_client.js`
  const source = fs.readFileSync(entry, 'utf8')
  const oldImport = 'var _awsSdk = require("aws-sdk");\n'
  const oldConfig = 'awsConfig: new _awsSdk.Config({\n      region\n    }),'
  assert.ok(source.includes(oldImport) && source.includes(oldConfig), 'Unexpected vendor AWS connector configuration')
  fs.writeFileSync(entry, source.replace(oldImport, '').replace(oldConfig, 'awsRegion: region,'))
  const cryptographyFile = 'src/plugins/data_source/server/cryptography_service.js'
  const cryptoSource = fs.readFileSync(cryptographyFile, 'utf8')
  const clientImport = 'require("@aws-crypto/client-node")'
  assert.ok(cryptoSource.includes(clientImport), 'Unexpected vendor AWS Encryption SDK import')
  fs.writeFileSync(cryptographyFile, cryptoSource.replace(clientImport,
    'require("../../../../aws-runtime/node_modules/@aws-crypto/client-node")'))
  const crypto = cryptography()
  const expected = { decryptedText: plaintext, encryptionContext: context }
  assert.deepEqual(await crypto.decodeAndDecrypt(fs.readFileSync(fixture, 'utf8')), expected)
  assert.deepEqual(await crypto.decodeAndDecrypt(await crypto.encryptAndEncode(plaintext, context)), expected)
  await verifyConnector(directory)
}
prepareOrVerify().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
