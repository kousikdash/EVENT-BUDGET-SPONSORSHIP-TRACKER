(() => {
  const API_BASE = "/api";

  async function request(path, options) {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options && options.headers)
      }
    });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || `Request failed with status ${response.status}.`);
    }
    return result;
  }

  function readLegacyEvents() {
    return new Promise((resolve, reject) => {
      const openRequest = indexedDB.open("eventledger");

      openRequest.onerror = () => reject(openRequest.error || new Error("Could not read existing browser data."));
      openRequest.onsuccess = () => {
        const db = openRequest.result;
        if (!db.objectStoreNames.contains("events")) {
          db.close();
          resolve({});
          return;
        }

        const transaction = db.transaction("events", "readonly");
        const getRequest = transaction.objectStore("events").getAll();
        getRequest.onsuccess = () => {
          const events = Object.fromEntries(
            getRequest.result.map(({ id, event }) => [id, event])
          );
          db.close();
          resolve(events);
        };
        getRequest.onerror = () => {
          db.close();
          reject(getRequest.error || new Error("Could not read existing browser data."));
        };
      };
    });
  }

  async function initialize(defaultEvents) {
    const stored = await request("/events");
    if (stored.events.length > 0) {
      return Object.fromEntries(stored.events.map(({ id, event }) => [id, event]));
    }

    const legacyEvents = await readLegacyEvents();
    const initialEvents = Object.keys(legacyEvents).length > 0 ? legacyEvents : defaultEvents;
    const result = await request("/events/bootstrap", {
      method: "POST",
      body: JSON.stringify({
        events: Object.entries(initialEvents).map(([id, event]) => ({ id, event }))
      })
    });
    return Object.fromEntries(result.events.map(({ id, event }) => [id, event]));
  }

  function saveEvent(id, event) {
    return request(`/events/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify({ event })
    });
  }

  function getEvent(id) {
    return request(`/events/${encodeURIComponent(id)}`);
  }

  function createEvent(id, event) {
    return request("/events", {
      method: "POST",
      body: JSON.stringify({ id, event })
    });
  }

  function deleteEvent(id) {
    return request(`/events/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  window.EventLedgerDatabase = { createEvent, deleteEvent, getEvent, initialize, saveEvent };
})();
