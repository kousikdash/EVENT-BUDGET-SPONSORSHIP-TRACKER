const assert = require("node:assert/strict");
const { beforeEach, describe, it } = require("node:test");
const modelPath = require.resolve("../models/eventModel");
const controllerPath = require.resolve("../controllers/eventController");
const eventModel = require(modelPath);
const records = new Map();

const fakeModel = {
  isValidEvent: eventModel.isValidEvent,
  async pingDatabase() {},
  async getEvents() {
    return [...records].map(([id, event]) => ({ id, event }));
  },
  async getEvent(id) {
    return records.has(id) ? { id, event: records.get(id) } : null;
  },
  async createEvent(id, event) {
    if (records.has(id)) {
      const error = new Error("Duplicate event ID.");
      error.code = 11000;
      throw error;
    }
    records.set(id, event);
    return { id, event };
  },
  async bootstrapEvents(events) {
    if (records.size === 0) {
      for (const { id, event } of events) records.set(id, event);
    }
    return [...records].map(([id, event]) => ({ id, event }));
  },
  async updateEvent(id, event) {
    if (!records.has(id)) return null;
    records.set(id, event);
    return { id, event };
  },
  async deleteEvent(id) {
    return records.delete(id);
  }
};

const originalModel = require.cache[modelPath].exports;
require.cache[modelPath].exports = fakeModel;
const controller = require(controllerPath);
require.cache[modelPath].exports = originalModel;

const validEvent = {
  badge: "TST",
  title: "Test Event",
  sponsorshipInflow: 0,
  categories: [{ name: "Venue", allocated: 100, spent: 0 }],
  transactions: []
};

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

beforeEach(() => records.clear());

describe("event API controller", () => {
  it("reports health and public sign-in configuration", async () => {
    const healthResponse = response();
    await controller.health({}, healthResponse);
    assert.deepEqual(healthResponse.body, { status: "ok", database: "connected" });

    const configResponse = response();
    await controller.config({}, configResponse);
    assert.equal(configResponse.statusCode, 503);
  });

  it("lists events and gets one event or returns 404", async () => {
    records.set("test-event", validEvent);
    const listResponse = response();
    await controller.listEvents({}, listResponse);
    assert.deepEqual(listResponse.body.events, [{ id: "test-event", event: validEvent }]);

    const foundResponse = response();
    await controller.getEvent({ params: { id: "test-event" } }, foundResponse);
    assert.deepEqual(foundResponse.body, { id: "test-event", event: validEvent });

    const missingResponse = response();
    await controller.getEvent({ params: { id: "missing" } }, missingResponse);
    assert.equal(missingResponse.statusCode, 404);
  });

  it("creates events and rejects invalid or duplicate records", async () => {
    const createdResponse = response();
    await controller.createEvent({ body: { id: "test-event", event: validEvent } }, createdResponse);
    assert.equal(createdResponse.statusCode, 201);

    const invalidResponse = response();
    await controller.createEvent({ body: { id: "invalid", event: {} } }, invalidResponse);
    assert.equal(invalidResponse.statusCode, 400);

    const duplicateResponse = response();
    await controller.createEvent({ body: { id: "test-event", event: validEvent } }, duplicateResponse);
    assert.equal(duplicateResponse.statusCode, 409);
  });

  it("bootstraps only valid unique event records", async () => {
    const validResponse = response();
    await controller.bootstrapEvents({
      body: { events: [{ id: "test-event", event: validEvent }] }
    }, validResponse);
    assert.equal(validResponse.statusCode, 201);

    const invalidResponse = response();
    await controller.bootstrapEvents({ body: { events: [] } }, invalidResponse);
    assert.equal(invalidResponse.statusCode, 400);
  });

  it("updates events and returns 400 or 404 for invalid and missing records", async () => {
    records.set("test-event", validEvent);
    const updatedEvent = { ...validEvent, title: "Updated Test Event" };
    const updatedResponse = response();
    await controller.updateEvent({
      params: { id: "test-event" },
      body: { event: updatedEvent }
    }, updatedResponse);
    assert.deepEqual(updatedResponse.body, { id: "test-event", event: updatedEvent });

    const invalidResponse = response();
    await controller.updateEvent({
      params: { id: "invalid/id" },
      body: { event: validEvent }
    }, invalidResponse);
    assert.equal(invalidResponse.statusCode, 400);

    const missingResponse = response();
    await controller.updateEvent({
      params: { id: "missing" },
      body: { event: validEvent }
    }, missingResponse);
    assert.equal(missingResponse.statusCode, 404);
  });

  it("deletes an event or returns 400 or 404", async () => {
    records.set("test-event", validEvent);
    const deletedResponse = response();
    await controller.removeEvent({ params: { id: "test-event" } }, deletedResponse);
    assert.deepEqual(deletedResponse.body, { id: "test-event", deleted: true });

    const invalidResponse = response();
    await controller.removeEvent({ params: { id: "bad/id" } }, invalidResponse);
    assert.equal(invalidResponse.statusCode, 400);

    const missingResponse = response();
    await controller.removeEvent({ params: { id: "missing" } }, missingResponse);
    assert.equal(missingResponse.statusCode, 404);
  });
});
