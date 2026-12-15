const assert = require("node:assert/strict");
const { it } = require("node:test");
const middlewarePath = require.resolve("../middleware/requireEntraAuth");
const envNames = [
  "ENTRA_TENANT_ID",
  "ENTRA_API_CLIENT_ID",
  "ENTRA_SPA_CLIENT_ID",
  "ENTRA_API_SCOPE",
  "DEV_AUTH_BYPASS",
  "NODE_ENV"
];

function loadMiddleware(environment) {
  const previous = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
  for (const name of envNames) {
    if (environment[name]) process.env[name] = environment[name];
    else delete process.env[name];
  }
  delete require.cache[middlewarePath];
  const middleware = require(middlewarePath);
  for (const name of envNames) {
    if (previous[name] === undefined) delete process.env[name];
    else process.env[name] = previous[name];
  }
  delete require.cache[middlewarePath];
  return middleware;
}

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

it("fails closed when Entra configuration is missing", () => {
  const requireAuth = loadMiddleware({});
  const result = response();
  requireAuth({ get: () => "" }, result, () => assert.fail("Unexpectedly authorized request."));
  assert.equal(result.statusCode, 503);
});

it("rejects protected API calls without a bearer token", () => {
  const requireAuth = loadMiddleware({
    ENTRA_TENANT_ID: "tenant-id",
    ENTRA_API_CLIENT_ID: "api-client-id",
    ENTRA_SPA_CLIENT_ID: "spa-client-id"
  });
  const result = response();
  requireAuth({ get: () => "" }, result, () => assert.fail("Unexpectedly authorized request."));
  assert.equal(result.statusCode, 401);
});

it("allows requests through only when the development bypass is enabled", () => {
  const requireAuth = loadMiddleware({
    DEV_AUTH_BYPASS: "true",
    NODE_ENV: "development"
  });
  const result = response();
  let continued = false;
  requireAuth({ get: () => "" }, result, () => { continued = true; });
  assert.equal(continued, true);
  assert.equal(result.statusCode, 200);
});

it("does not bypass authentication in production", () => {
  const requireAuth = loadMiddleware({
    DEV_AUTH_BYPASS: "true",
    NODE_ENV: "production"
  });
  const result = response();
  requireAuth({ get: () => "" }, result, () => assert.fail("Production bypassed authentication."));
  assert.equal(result.statusCode, 503);
});
