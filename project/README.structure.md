# EventLedger Repository Structure

## CE1

The complete vanilla HTML, CSS, and JavaScript implementation:

- `index.html`
- `css/style.css`
- `js/script.js`
- `js/database.js`
- Express/MongoDB API

Run:

```powershell
cd CE1
npm install
Copy-Item .env.example .env
npm start
```

## CE2

The backend project using an MVC structure:

- `routes/` - API route definitions
- `controllers/` - request handling
- `models/` - validation and MongoDB persistence
- `middleware/` - authentication
- `tests/` - backend tests
- `postman/` - API collection

Run:

```powershell
cd CE2
npm install
Copy-Item .env.example .env
npm start
```

## FE

The React frontend project.

Run:

```powershell
cd FE
npm install
npm start
```

The frontend uses `/api` and proxies API requests to the backend at `http://127.0.0.1:3000`.
