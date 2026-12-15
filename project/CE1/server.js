require("dotenv").config();

const path = require("node:path");
const express = require("express");
const eventController = require("./controllers/eventController");
const eventModel = require("./models/eventModel");
const requireEntraAuth = require("./middleware/requireEntraAuth");

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

app.use("/css", express.static(path.join(__dirname, "css")));
app.use("/js", express.static(path.join(__dirname, "js")));
app.get("/style.css", (_request, response) => {
  response.sendFile(path.join(__dirname, "css", "style.css"));
});
app.get("/database.js", (_request, response) => {
  response.sendFile(path.join(__dirname, "js", "database.js"));
});
app.get("/script.js", (_request, response) => {
  response.sendFile(path.join(__dirname, "js", "script.js"));
});

app.get("/api/health", eventController.health);
app.get("/api/config", eventController.config);
app.use("/api", requireEntraAuth);
app.get("/api/events", eventController.listEvents);
app.get("/api/events/:id", eventController.getEvent);
app.post("/api/events", eventController.createEvent);
app.post("/api/events/bootstrap", eventController.bootstrapEvents);
app.put("/api/events/:id", eventController.updateEvent);
app.delete("/api/events/:id", eventController.removeEvent);

app.get("/", (_request, response) => {
  response.sendFile(path.join(__dirname, "index.html"));
});

app.use((_request, response) => {
  response.status(404).send("Not found.");
});

app.use((error, _request, response, _next) => {
  console.error("Request failed:", error);
  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({ error: "Request body must contain valid JSON." });
    return;
  }
  response.status(500).json({ error: "The server could not complete the request." });
});

async function startServer() {
  const devAuthBypass = process.env.DEV_AUTH_BYPASS === "true";
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required.");
  }
  await eventModel.connectDatabase();
  app.listen(port, "127.0.0.1", () => {
    console.log(`CE1 is running at http://127.0.0.1:${port}`);
    if (devAuthBypass) {
      console.warn("WARNING: API authentication is bypassed for local development.");
    }
  });
}

startServer().catch(error => {
  console.error("Unable to start CE1:", error);
  process.exitCode = 1;
});

process.on("SIGINT", () => eventModel.closeDatabase().finally(() => process.exit(0)));
process.on("SIGTERM", () => eventModel.closeDatabase().finally(() => process.exit(0)));
