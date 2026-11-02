const pool = require('../../config/db')

async function recordAudit(actorId, action, objectType, objectId, result, client = pool) {
  await client.query(
    `INSERT INTO audit.audit_events (actor_id, action, object_type, object_id, result)
     VALUES ($1, $2, $3, $4, $5)`,
    [actorId ?? null, action, objectType, objectId == null ? null : String(objectId), result]
  )
}

module.exports = { recordAudit }
