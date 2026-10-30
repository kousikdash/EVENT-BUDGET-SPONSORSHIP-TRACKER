const { MongoClient } = require("mongodb");

const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "eventledger";
let client;
let database;
let events;

async function connectDatabase() {
  if (!mongoUri) {
    throw new Error("MONGODB_URI is required to start EventLedger.");
  }

  client = new MongoClient(mongoUri);
  await client.connect();
  database = client.db(databaseName);
  events = database.collection("events");
  await events.createIndex({ id: 1 }, { unique: true });
}

function collection() {
  if (!events) {
    throw new Error("MongoDB has not been connected.");
  }
  return events;
}

function isValidEvent(event) {
  return Boolean(
    event &&
    typeof event === "object" &&
    typeof event.badge === "string" &&
    typeof event.title === "string" &&
    Number.isFinite(event.sponsorshipInflow) &&
    event.sponsorshipInflow >= 0 &&
    Array.isArray(event.categories) &&
    event.categories.every(category =>
      category &&
      typeof category.name === "string" &&
      Number.isFinite(category.allocated) &&
      category.allocated >= 0 &&
      Number.isFinite(category.spent) &&
      category.spent >= 0
    ) &&
    Array.isArray(event.transactions) &&
    event.transactions.every(transaction =>
      transaction &&
      Number.isFinite(transaction.id) &&
      ["EXPENSE", "INFLOW"].includes(transaction.type) &&
      typeof transaction.category === "string" &&
      Number.isFinite(transaction.amount) &&
      transaction.amount > 0 &&
      typeof transaction.desc === "string" &&
      typeof transaction.date === "string" &&
      typeof transaction.user === "string"
    )
  );
}

function toApiEvent(document) {
  if (!document) return null;
  return { id: document.id, event: document.event };
}

async function pingDatabase() {
  if (!database) {
    throw new Error("MongoDB has not been connected.");
  }
  await database.command({ ping: 1 });
}

async function getEvents() {
  const records = await collection().find({}, { projection: { _id: 0 } }).sort({ id: 1 }).toArray();
  return records.map(toApiEvent);
}

async function getEvent(id) {
  const record = await collection().findOne({ id }, { projection: { _id: 0 } });
  return toApiEvent(record);
}

async function createEvent(id, event) {
  await collection().insertOne({ id, event });
  return { id, event };
}

async function bootstrapEvents(records) {
  const store = collection();
  if (await store.countDocuments() === 0) {
    try {
      await store.insertMany(records.map(({ id, event }) => ({ id, event })));
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  return getEvents();
}

async function updateEvent(id, event) {
  const result = await collection().updateOne({ id }, { $set: { event } });
  return result.matchedCount ? { id, event } : null;
}

async function deleteEvent(id) {
  const result = await collection().deleteOne({ id });
  return result.deletedCount > 0;
}

async function closeDatabase() {
  if (client) await client.close();
}

module.exports = {
  bootstrapEvents,
  closeDatabase,
  connectDatabase,
  createEvent,
  deleteEvent,
  getEvent,
  getEvents,
  isValidEvent,
  pingDatabase,
  updateEvent
};
