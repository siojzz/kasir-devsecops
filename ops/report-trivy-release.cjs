const assert = require('node:assert/strict')
const fs = require('node:fs')

const args = process.argv.slice(2)
const requireZero = args[0] === '--require-zero'
if (requireZero) args.shift()
const [reportPath, expectedImageId, outputPath = 'trivy-high-critical.json'] = args
assert.ok(reportPath && /^sha256:[a-f0-9]{64}$/.test(expectedImageId),
  'Usage: node ops/report-trivy-release.cjs [--require-zero] trivy.json sha256:<image-id> [findings.json]')

const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'))
assert.equal(report.Metadata?.ImageID, expectedImageId, 'Trivy scanned a different image')
assert.ok(Array.isArray(report.Results) && report.Results.length > 0, 'Trivy returned no scanned targets')

const bySeverity = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, UNKNOWN: 0 }
const findings = report.Results.flatMap((result) => {
  assert.ok(result.Target && result.Type, 'Trivy result has no target or package type')
  const vulnerabilities = result.Vulnerabilities ?? []
  assert.ok(Array.isArray(vulnerabilities), 'Invalid Trivy vulnerability result')
  for (const { Severity } of vulnerabilities) {
    const severity = Object.hasOwn(bySeverity, Severity) ? Severity : 'UNKNOWN'
    bySeverity[severity]++
  }
  return vulnerabilities
    .filter(({ Severity }) => Severity === 'HIGH' || Severity === 'CRITICAL')
    .map(({ VulnerabilityID, Severity, PkgName, PkgPath, InstalledVersion, FixedVersion }) => ({
      severity: Severity,
      id: VulnerabilityID,
      target: result.Target,
      type: result.Type,
      path: PkgPath || result.Target,
      package: PkgName,
      installed: InstalledVersion,
      fixed: FixedVersion || null
    }))
})
findings.sort((a, b) => a.severity.localeCompare(b.severity) ||
  a.target.localeCompare(b.target) || a.package.localeCompare(b.package) || a.id.localeCompare(b.id))
const high = findings.filter(({ severity }) => severity === 'HIGH').length
const critical = findings.length - high
const total = Object.values(bySeverity).reduce((sum, count) => sum + count, 0)
fs.writeFileSync(outputPath, JSON.stringify({ imageId: expectedImageId, high, critical, bySeverity, findings }, null, 2) + '\n')

const safeCell = (value) => String(value ?? '').replace(/[\r\n]/g, ' ')
  .replace(/[&<>|\\\[\]()*_!\x60]/g, (char) => '&#' + char.charCodeAt(0) + ';')
const byPackage = new Map()
for (const item of findings) {
  const key = JSON.stringify([item.target, item.package])
  const row = byPackage.get(key) ?? { target: item.target, package: item.package, high: 0, critical: 0 }
  if (item.severity === 'CRITICAL') row.critical++
  else row.high++
  byPackage.set(key, row)
}

const lines = [
  '## Trivy release check',
  '',
  'Image ' + expectedImageId,
  '',
  '**High ' + high + ' · Critical ' + critical + '**',
  '',
  'All severities: ' + Object.entries(bySeverity).map(([severity, count]) => severity + ' ' + count).join(' · '),
  ''
]
if (findings.length) {
  lines.push('| Target | Package | High | Critical |', '|---|---|---:|---:|')
  for (const row of byPackage.values()) {
    lines.push('| ' + [row.target, row.package, row.high, row.critical].map(safeCell).join(' | ') + ' |')
  }
  lines.push('', 'The artifact contains each finding, its package path, and the fixed version reported by Trivy.', '')
}
const summary = lines.join('\n') + '\n'
process.stdout.write(summary)
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)
process.exitCode = (requireZero ? total : findings.length) > 0 ? 1 : 0
