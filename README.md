# EventLedger

The repository is organized into three independent projects:

## CE1 - HTML, CSS, JavaScript, and API

CE1 is the standalone vanilla frontend with its Express/MongoDB API.

```powershell
cd CE1
npm install
Copy-Item .env.example .env
# Set MONGODB_URI in .env
npm start
```

## CE2 - Backend API

CE2 contains the MVC backend, routes, authentication middleware, tests, and Postman collection.

```powershell
cd CE2
npm install
Copy-Item .env.example .env
# Set MONGODB_URI and the Entra settings, or enable DEV_AUTH_BYPASS for local development.
npm start
```

Run backend tests from `CE2` with `npm test`.

## FE - React frontend

FE is the React/Vite frontend. React Context shares the signed-in user and active event across the app and its child components. Start CE2 first so the `/api` development proxy can reach the backend on port 3000.

```powershell
cd FE
npm install
npm start
```

The frontend is available at `http://127.0.0.1:5173`.

Never commit `.env` files, database files, or credentials.
