require("dotenv").config();

const express = require("express");
const cors = require("cors");
const eventController = require("./controllers/eventController");
const eventModel = require("./models/eventModel");
const eventRoutes = require("./routes/eventRoutes");

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || "").split(",").map(origin => origin.trim()).filter(Boolean)
);
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  },
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.get("/api/health", eventController.health);
app.get("/api/config", eventController.config);
app.use("/api/events", eventRoutes);

app.use("/api", (_request, response) => {
  response.status(404).json({ error: "API route was not found." });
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

let server;

function closeDatabase() {
  const finishShutdown = async () => {
    try {
      await eventModel.closeDatabase();
      process.exit(0);
    } catch (error) {
      console.error("Unable to close MongoDB cleanly:", error);
      process.exit(1);
    }
  };
  if (server) {
    server.close(() => {
      void finishShutdown();
    });
  } else {
    void finishShutdown();
  }
}

async function startServer() {
  const devAuthBypass = process.env.DEV_AUTH_BYPASS === "true";
  if (devAuthBypass && process.env.NODE_ENV === "production") {
    throw new Error("DEV_AUTH_BYPASS cannot be enabled in production.");
  }

  const missingSettings = [
    "MONGODB_URI",
    ...(devAuthBypass ? [] : [
      "ENTRA_TENANT_ID",
      "ENTRA_API_CLIENT_ID",
      "ENTRA_SPA_CLIENT_ID"
    ])
  ].filter(name => !process.env[name]);
  if (missingSettings.length > 0) {
    throw new Error(`Missing required environment variables: ${missingSettings.join(", ")}`);
  }

  await eventModel.connectDatabase();
  const host = devAuthBypass ? "127.0.0.1" : "0.0.0.0";
  server = app.listen(port, host, () => {
    console.log(`EventLedger is running on port ${port}`);
    console.log(`MongoDB database: ${process.env.MONGODB_DB || "eventledger"}`);
    if (devAuthBypass) {
      console.warn("WARNING: API authentication is bypassed for local development only.");
    }
  });
}

startServer().catch(error => {
  console.error("Unable to start EventLedger:", error);
  process.exitCode = 1;
});

process.on("SIGINT", closeDatabase);
process.on("SIGTERM", closeDatabase);
