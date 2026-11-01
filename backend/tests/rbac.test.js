
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  requireRole,
} = require("../src/modules/auth/authMiddleware");

function checkAdminAccess(auth) {
  let status = 200;
  let response = null;
  let allowed = false;

  const req = { auth };
  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(data) {
      response = data;
      return this;
    },
  };

  requireRole("ADMIN")(req, res, () => {
    allowed = true;
  });

  return { status, response, allowed };
}

test("Pengguna tanpa login ditolak", () => {
  const result = checkAdminAccess(undefined);

  assert.equal(result.status, 401);
  assert.equal(result.allowed, false);
});

test("Kasir tidak boleh mengakses fitur Admin", () => {
  const result = checkAdminAccess({
    user: { id: 2, role: "KASIR" },
  });

  assert.equal(result.status, 403);
  assert.equal(result.allowed, false);
});

test("Admin boleh mengakses fitur Admin", () => {
  const result = checkAdminAccess({
    user: { id: 1, role: "ADMIN" },
  });

  assert.equal(result.allowed, true);
});
