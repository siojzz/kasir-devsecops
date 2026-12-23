const HttpConnector = require('elasticsearch/src/lib/connectors/http')
const { defaultProvider } = require('../../../../../../aws-runtime/node_modules/@aws-sdk/credential-provider-node')
const { Sha256 } = require('../../../../../../aws-runtime/node_modules/@aws-crypto/sha256-js')
const { SignatureV4 } = require('../../../../../../aws-runtime/node_modules/@smithy/signature-v4')
const { parse } = require('node:querystring')

module.exports = class AwsConnector extends HttpConnector {
  constructor(host, config) {
    super(host, config)
    this.credentials = defaultProvider()
    this.region = config.awsRegion
    this.service = config.service ?? 'es'
  }

  request(params, callback) {
    let cancelled = false
    let abort
    const headers = { ...params.headers }
    const auth = headers.auth
    delete headers.auth
    const outgoing = { ...params, headers }
    this.sign(outgoing, auth).then(
      (signedHeaders) => {
        if (!cancelled) {
          abort = super.request({ ...outgoing, headers: signedHeaders }, callback)
        }
      },
      (error) => {
        if (!cancelled) callback(error)
      },
    )
    return () => {
      cancelled = true
      abort?.()
    }
  }

  async sign(params, auth) {
    const request = this.makeReqParams(params)
    const region = auth?.region ?? this.region
    if (typeof region !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(region)) {
      throw new Error('AWS region is missing or invalid')
    }
    const credentials = auth?.credentials
    const signer = new SignatureV4({
      credentials: credentials?.accessKeyId ? credentials : this.credentials,
      region,
      service: auth?.service ?? this.service,
      sha256: Sha256,
    })
    const separator = request.path.indexOf('?')
    const path = separator < 0 ? request.path : request.path.slice(0, separator)
    const query = separator < 0 ? undefined : parse(request.path.slice(separator + 1))
    const headers = Object.fromEntries(Object.entries(request.headers ?? {}).map(
      ([name, value]) => [name.toLowerCase(), Array.isArray(value) ? value.join(',') : String(value)],
    ))
    const host = request.hostname.includes(':') ? `[${request.hostname}]` : request.hostname
    const defaultPort = request.protocol === 'https:' ? 443 : 80
    headers.host = request.port && Number(request.port) !== defaultPort ? `${host}:${request.port}` : host
    const signed = await signer.sign({
      method: request.method,
      protocol: request.protocol,
      hostname: request.hostname,
      port: request.port,
      path,
      query,
      headers,
      body: params.body,
    })
    return signed.headers
  }
}
