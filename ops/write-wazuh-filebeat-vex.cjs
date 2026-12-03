const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const [scanPath, imageId, evidenceDir, binaryHash, outputPath] = process.argv.slice(2)
assert.ok(scanPath && /^sha256:[a-f0-9]{64}$/.test(imageId) && evidenceDir && outputPath,
  'Usage: write-wazuh-filebeat-vex.cjs scan.json image-id evidence-directory binary-sha256 output.json')

const scan = JSON.parse(fs.readFileSync(scanPath, 'utf8'))
assert.equal(scan.Metadata?.ImageID, imageId, 'Raw scan and Manager image IDs differ')

const advisory = 'CVE-2025-68388'
const filebeat = 'usr/share/filebeat/bin/filebeat'
const componentPurl = 'pkg:golang/github.com/elastic/beats/v7@v7.0.0-20210112191753-aacf9ecd9c49%2Bdirty'
const matches = scan.Results.flatMap(({ Target, Type, Vulnerabilities = [] }) =>
  Vulnerabilities.filter(({ VulnerabilityID }) => VulnerabilityID === advisory)
    .map((finding) => ({ ...finding, Target, Type })))
assert.equal(matches.length, 1, 'Expected one occurrence of the Packetbeat advisory')
const [finding] = matches
assert.equal(finding.Severity, 'HIGH')
assert.equal(finding.Type, 'gobinary')
assert.equal(finding.Target.replace(/^\//, ''), filebeat)
assert.equal((finding.PkgPath || finding.Target).replace(/^\//, ''), filebeat)
assert.equal(finding.PkgIdentifier?.PURL, componentPurl)

const packages = fs.readFileSync(path.join(evidenceDir, 'filebeat-packages.txt'), 'utf8').trim().split(/\r?\n/)
assert.ok(packages.includes('github.com/elastic/beats/v7/filebeat'), 'Filebeat entrypoint missing from build evidence')
assert.ok(!packages.some((name) => /^github\.com\/elastic\/beats(?:\/v7)?\/packetbeat(?:\/|$)/.test(name)),
  'Packetbeat is present in the build')
assert.match(binaryHash, /^[a-f0-9]{64}$/)
assert.equal(binaryHash, fs.readFileSync(path.join(evidenceDir, 'filebeat-sha256.txt'), 'utf8').trim(),
  'The binary in the scanned image does not match the build evidence')

const repoDigests = scan.Metadata.RepoDigests?.filter((ref) =>
  /^(?:docker\.io\/library\/)?kasir-wazuh-manager@sha256:[a-f0-9]{64}$/.test(ref)) ?? []
assert.equal(repoDigests.length, 1, 'Expected one immutable Manager repository digest in the Trivy report')
const productDigest = repoDigests[0].split('@')[1]
const document = {
  '@context': 'https://openvex.dev/ns/v0.2.0',
  '@id': `urn:kasir:openvex:wazuh-manager:${productDigest}`,
  author: 'Kasir DevSecOps release assessment',
  timestamp: new Date().toISOString(),
  version: 1,
  statements: [{
    vulnerability: {
      name: advisory,
      '@id': 'https://github.com/advisories/GHSA-fj69-23m4-ccvv',
    },
    products: [{
      '@id': `pkg:oci/kasir-wazuh-manager@${productDigest}`,
      subcomponents: [{ '@id': componentPurl }],
    }],
    status: 'not_affected',
    justification: 'vulnerable_code_not_present',
    impact_statement: `Image ${imageId} contains Filebeat with binary SHA-256 ${binaryHash}. Its build import graph contains Filebeat and excludes Packetbeat.`,
  }],
}
fs.writeFileSync(outputPath, JSON.stringify(document, null, 2) + '\n')
