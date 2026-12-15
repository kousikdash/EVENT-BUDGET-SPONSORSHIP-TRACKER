const eventModel = require("../models/eventModel");

async function health(_request, response) {
  await eventModel.pingDatabase();
  response.json({ status: "ok", database: "connected" });
}

async function config(_request, response) {
  const { ENTRA_TENANT_ID, ENTRA_SPA_CLIENT_ID, ENTRA_API_CLIENT_ID } = process.env;
  if (!ENTRA_TENANT_ID || !ENTRA_SPA_CLIENT_ID || !ENTRA_API_CLIENT_ID) {
    response.status(503).json({ error: "Entra authentication is not configured." });
    return;
  }

  response.json({
    tenantId: ENTRA_TENANT_ID,
    clientId: ENTRA_SPA_CLIENT_ID,
    apiScope: process.env.ENTRA_API_SCOPE || `api://${ENTRA_API_CLIENT_ID}/access_as_user`
  });
}

async function listEvents(_request, response) {
  response.json({ events: await eventModel.getEvents() });
}

async function getEvent(request, response) {
  const record = await eventModel.getEvent(request.params.id);
  if (!record) {
    response.status(404).json({ error: "Event was not found." });
    return;
  }
  response.json(record);
}

function isValidId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
}

async function bootstrapEvents(request, response) {
  const events = request.body && request.body.events;
  if (
    !Array.isArray(events) ||
    events.length === 0 ||
    events.some(record =>
      !record ||
      typeof record !== "object" ||
      !isValidId(record.id) ||
      !eventModel.isValidEvent(record.event)
    ) ||
    new Set(events.map(record => record.id)).size !== events.length
  ) {
    response.status(400).json({ error: "Initial event data is invalid." });
    return;
  }

  response.status(201).json({ events: await eventModel.bootstrapEvents(events) });
}

async function createEvent(request, response) {
  const { id, event } = request.body || {};
  if (!isValidId(id) || !eventModel.isValidEvent(event)) {
    response.status(400).json({ error: "Event data is invalid." });
    return;
  }

  try {
    response.status(201).json(await eventModel.createEvent(id, event));
  } catch (error) {
    if (error.code === 11000) {
      response.status(409).json({ error: "An event with this ID already exists." });
      return;
    }
    throw error;
  }
}

async function updateEvent(request, response) {
  const { id } = request.params;
  const { event } = request.body || {};

  if (!isValidId(id) || !eventModel.isValidEvent(event)) {
    response.status(400).json({ error: "Event data is invalid." });
    return;
  }

  const updated = await eventModel.updateEvent(id, event);
  if (!updated) {
    response.status(404).json({ error: "Event was not found." });
    return;
  }
  response.json(updated);
}

async function removeEvent(request, response) {
  if (!isValidId(request.params.id)) {
    response.status(400).json({ error: "Event ID is invalid." });
    return;
  }
  if (!await eventModel.deleteEvent(request.params.id)) {
    response.status(404).json({ error: "Event was not found." });
    return;
  }
  response.json({ id: request.params.id, deleted: true });
}

module.exports = {
  bootstrapEvents,
  config,
  createEvent,
  getEvent,
  health,
  listEvents,
  removeEvent,
  updateEvent
};
