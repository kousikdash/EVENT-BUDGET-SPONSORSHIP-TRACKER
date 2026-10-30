const jwt = require("jsonwebtoken");
const jwksClient = require("jwks-rsa");

const tenantId = process.env.ENTRA_TENANT_ID;
const apiClientId = process.env.ENTRA_API_CLIENT_ID;
const spaClientId = process.env.ENTRA_SPA_CLIENT_ID;
const developmentAuthBypass =
  process.env.NODE_ENV !== "production" && process.env.DEV_AUTH_BYPASS === "true";
const requiredScope = (process.env.ENTRA_API_SCOPE || `api://${apiClientId}/access_as_user`).split("/").pop();
const issuer = tenantId && `https://login.microsoftonline.com/${tenantId}/v2.0`;
const signingKeys = tenantId
  ? jwksClient({
      jwksUri: `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`,
      cache: true,
      rateLimit: true
    })
  : null;

function requireEntraAuth(request, response, next) {
  if (developmentAuthBypass) {
    next();
    return;
  }

  if (!tenantId || !apiClientId || !spaClientId || !signingKeys) {
    response.status(503).json({ error: "Entra authentication is not configured." });
    return;
  }

  const authorization = request.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    response.status(401).json({ error: "A valid Entra bearer token is required." });
    return;
  }

  jwt.verify(
    match[1],
    (header, callback) => {
      signingKeys.getSigningKey(header.kid, (error, key) => {
        callback(error, key && key.getPublicKey());
      });
    },
    { algorithms: ["RS256"], audience: apiClientId, issuer },
    (error, claims) => {
      if (error || !claims || claims.tid !== tenantId) {
        response.status(401).json({ error: "The Entra access token is invalid or expired." });
        return;
      }

      const scopes = typeof claims.scp === "string" ? claims.scp.split(" ") : [];
      if (claims.azp !== spaClientId || !scopes.includes(requiredScope)) {
        response.status(403).json({ error: "The token does not have the required API access." });
        return;
      }

      request.auth = claims;
      next();
    }
  );
}

module.exports = requireEntraAuth;
