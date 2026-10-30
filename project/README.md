# EventLedger

EventLedger is an Express application with MongoDB Atlas persistence, Microsoft Entra ID authentication, and a browser UI served by the same backend.

## Deploy on Render

This repository includes `render.yaml` for a Render Blueprint. A live Render URL requires deploying the project from a connected Git repository and supplying your own Atlas and Entra configuration; do not put those credentials in source control.

1. **Create MongoDB Atlas resources.** Create a database user with only the permissions needed for the EventLedger database, then copy the Atlas connection string. Replace the password and host, URL-encode special characters in the password, and use the `eventledger` database. For network access, allow Render's outbound IP addresses if your Render plan provides stable addresses. Otherwise, Atlas may require a broader IP allowlist; use a strong unique database password and restrict the database user's permissions.
2. **Register two Microsoft Entra applications.**
   - Register `EventLedger API` as a single-tenant app. Under **Expose an API**, set the Application ID URI to `api://<API_CLIENT_ID>` and add the delegated scope `access_as_user`. In the API app manifest, set `requestedAccessTokenVersion` to `2` so the API's v2 issuer/audience checks match the tokens it validates.
   - Register `EventLedger Web` as a single-page application. Add the final Render site URL as a redirect URI; add `http://localhost:3000/` for local development. Under API permissions, add the API's delegated `access_as_user` permission and grant consent as required by your tenant.
3. **Create the Render service.** Push this project to a Git provider, select **New > Blueprint** in Render, and select the repository. Render reads `render.yaml`. The Node server binds to `0.0.0.0` and uses Render's `PORT`.
4. **Set service environment variables** in Render's service **Environment** page. Enter secrets directly in the dashboard, never in the repository:
   - `MONGODB_URI`: Atlas connection string (secret).
   - `MONGODB_DB`: `eventledger`.
   - `ENTRA_TENANT_ID`: Entra tenant/directory ID.
   - `ENTRA_API_CLIENT_ID`: API app registration's client ID.
   - `ENTRA_SPA_CLIENT_ID`: Web/SPA app registration's client ID.
   - `ENTRA_API_SCOPE`: `api://<API_CLIENT_ID>/access_as_user`.
   - `CORS_ORIGINS`: comma-separated exact origins of separately hosted frontends. For the included UI served by this same Render service, leave it empty; same-origin requests do not need CORS.
5. Redeploy after setting the variables. The service URL shown by Render is the deployed site URL. Its API base URL is `https://<your-render-service>.onrender.com/api`; `/api/health` reports whether the MongoDB connection is available.

For local development, copy `.env.example` to `.env`, fill in the values, set `DEV_AUTH_BYPASS=true` and `NODE_ENV=development` to use the local-only demo mode, and run:

```powershell
npm install
npm start
```

`.env` is ignored by Git. Never commit it or share the Atlas URI or bearer tokens.

With `DEV_AUTH_BYPASS=true`, local event reads and writes work without Entra sign-in. The server binds to `127.0.0.1` in this mode and refuses to start if `NODE_ENV=production`. Never enable the bypass for a deployed or network-accessible service.

## API reference

Use the deployed base URL `https://<your-render-service>.onrender.com/api` in the examples below. Replace `<event-id>` with the event ID returned by a successful create. All protected endpoints require:

```http
Authorization: Bearer <Entra access token for the access_as_user scope>
Content-Type: application/json
```

The health and public sign-in configuration endpoints do not require a bearer token. No live base URL can be supplied until the Render service has been deployed.

### Health

```http
GET https://<your-render-service>.onrender.com/api/health
```

Expected: `200 OK`

```json
{ "status": "ok", "database": "connected" }
```

MongoDB unavailable: `500 Internal Server Error`, with a JSON error response.

### Read all events

```http
GET https://<your-render-service>.onrender.com/api/events
Authorization: Bearer <access-token>
```

Expected: `200 OK`

```json
{
  "events": [
    {
      "id": "stf2026",
      "event": {
        "badge": "STF26",
        "title": "Spring Tech Fest 2026",
        "sponsorshipInflow": 12000,
        "categories": [],
        "transactions": []
      }
    }
  ]
}
```

### Read one event

```http
GET https://<your-render-service>.onrender.com/api/events/<event-id>
Authorization: Bearer <access-token>
```

Expected: `200 OK` with `{ "id": "...", "event": { ... } }`. Unknown ID: `404 Not Found`, `{ "error": "Event was not found." }`.

### Create an event

```http
POST https://<your-render-service>.onrender.com/api/events
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{
  "id": "stf2027",
  "event": {
    "badge": "STF27",
    "title": "Spring Tech Fest 2027",
    "sponsorshipInflow": 0,
    "categories": [
      { "name": "Venue & Permits", "allocated": 5000, "spent": 0 }
    ],
    "transactions": []
  }
}
```

Expected: `201 Created`, `{ "id": "stf2027", "event": { ... } }`. Invalid ID or event: `400 Bad Request`, `{ "error": "Event data is invalid." }`. Duplicate ID: `409 Conflict`, `{ "error": "An event with this ID already exists." }`.

### Update an event

```http
PUT https://<your-render-service>.onrender.com/api/events/<event-id>
Authorization: Bearer <access-token>
Content-Type: application/json
```

Send the complete event object:

```json
{
  "event": {
    "badge": "STF27",
    "title": "Spring Technology Festival 2027",
    "sponsorshipInflow": 1500,
    "categories": [
      { "name": "Venue & Permits", "allocated": 5000, "spent": 250 }
    ],
    "transactions": []
  }
}
```

Expected: `200 OK`, `{ "id": "<event-id>", "event": { ... } }`. Invalid body or ID: `400 Bad Request`. Unknown ID: `404 Not Found`.

### Delete an event

```http
DELETE https://<your-render-service>.onrender.com/api/events/<event-id>
Authorization: Bearer <access-token>
```

Expected: `200 OK`, `{ "id": "<event-id>", "deleted": true }`. Invalid ID: `400 Bad Request`. Unknown ID: `404 Not Found`.

### Authentication errors

- Missing, expired, malformed, or invalid-audience token: `401 Unauthorized`.
- Valid token without the expected SPA client or delegated scope: `403 Forbidden`.
- Entra environment variables not configured: `503 Service Unavailable`.
- Unknown API path: `404 Not Found`.

`POST /api/events/bootstrap` remains available to initialize the initial event set. It requires the same bearer token and accepts `{ "events": [{ "id": "...", "event": { ... } }] }`. Invalid input returns `400`; it only inserts the initial batch when the collection is empty.

## Postman

Import `postman/EventLedger.postman_collection.json`. Set collection variables:

- `baseUrl`: `https://<your-render-service>.onrender.com/api`
- `tenantId`: your Entra tenant ID
- `spaClientId`: the Web SPA app's client ID
- `apiClientId`: the API app's client ID
- `accessToken`: an Entra access token for `api://<API_CLIENT_ID>/access_as_user`

For Postman's **OAuth 2.0** token helper, use Authorization Code (With PKCE), the tenant's v2 authorize/token URLs, the SPA client ID, and scopes `openid profile api://<API_CLIENT_ID>/access_as_user`. Add Postman's callback URL (`https://oauth.pstmn.io/v1/browser-callback`) as a SPA redirect URI in Entra. Use the resulting **access token**, not the ID token, as the bearer token. Run the collection in order: create, read all, read one, update, and delete. The collection includes health, invalid-input, and missing-record checks.

## Data and security notes

- MongoDB Atlas is the system of record. The API connects at startup and refuses to start without `MONGODB_URI`.
- The prior SQLite database is not automatically copied to Atlas. Export/import old data separately before switching production traffic if it must be retained.
- The frontend currently has a visual-only email/password demo form; it does not authenticate or issue API tokens. Sample dashboard data is local to the page and is not saved.
- The API still validates Entra token signature, issuer, audience, tenant, client, and delegated scope for every event endpoint. Direct API clients must supply a valid bearer token.
- Because the demo form does not provide an Entra token, frontend event reads and writes remain unavailable until real authentication is integrated. Do not treat the demo form as account security.
- The included UI and API share one origin, so CORS is not needed for the normal deployment. For a separately hosted frontend, list its exact HTTPS origin(s) in `CORS_ORIGINS`.
- Configure Atlas network access for the Render service before deployment verification. Do not expose the database user credentials in frontend code or Postman collections.

## Final verification checklist

- [ ] Render shows the service as **Live** and `GET <baseUrl>/health` returns `200` with `"database": "connected"`.
- [ ] In Postman, set the deployed `baseUrl` and an Entra **access token**, then run the collection. Confirm create `201`, list/read `200`, update `200`, delete `200`, invalid input `400`, and missing record `404`.
- [ ] Sign in to the deployed UI with Microsoft. Confirm the event list loads, the **New Event** button creates an event, recording a transaction updates it, and **Delete Event** removes it.
- [ ] In Atlas Data Explorer, open the configured database and `events` collection. Confirm the created `id`/`event` document appears, its changed fields persist after a page reload, and the deleted document is gone.
- [ ] If the UI and API are on different origins, set `CORS_ORIGINS` to the exact UI origin(s), redeploy, and check browser DevTools for successful preflight/API responses without CORS errors. Same-origin deployment needs no CORS allowlist entry.

## MVC project structure

- `models/eventModel.js` handles event validation and MongoDB persistence.
- `controllers/eventController.js` handles API requests.
- `middleware/requireEntraAuth.js` validates Entra bearer tokens.
- `views/index.html` contains the view.
- `public/js/` and `public/css/` contain browser assets.
- `server.js` configures Express, CORS, routes, and startup.
