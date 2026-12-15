import { createContext, useContext, useMemo, useState } from "react";

export const defaultEvents = {
  stf2026: {
    badge: "STF26",
    title: "Spring Tech Fest 2026",
    sponsorshipInflow: 12000,
    categories: [
      { name: "Venue & Permits", allocated: 5000, spent: 4200 },
      { name: "Food & Catering", allocated: 4500, spent: 4800 },
      { name: "Marketing & Swag", allocated: 3500, spent: 1500 },
      { name: "Sound & A/V", allocated: 2000, spent: 0 }
    ],
    transactions: []
  },
  amg2026: {
    badge: "AMG26",
    title: "Annual Music Gala",
    sponsorshipInflow: 0,
    categories: [
      { name: "Venue & Permits", allocated: 4950, spent: 0 },
      { name: "Food & Catering", allocated: 4800, spent: 0 },
      { name: "Marketing & Swag", allocated: 3375, spent: 0 },
      { name: "Sound & A/V", allocated: 1875, spent: 0 }
    ],
    transactions: []
  }
};

const EventLedgerContext = createContext(undefined);

export function EventLedgerProvider({ children }) {
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [events, setEvents] = useState(defaultEvents);
  const [activeEventId, setActiveEventId] = useState("stf2026");
  const activeEvent = events[activeEventId] || Object.values(events)[0];

  const contextValue = useMemo(() => ({
    authenticatedUser,
    setAuthenticatedUser,
    events,
    setEvents,
    activeEventId,
    setActiveEventId,
    activeEvent
  }), [authenticatedUser, events, activeEventId, activeEvent]);

  return (
    <EventLedgerContext.Provider value={contextValue}>
      {children}
    </EventLedgerContext.Provider>
  );
}

export function useEventLedger() {
  const context = useContext(EventLedgerContext);
  if (!context) {
    throw new Error("useEventLedger must be used within an EventLedgerProvider.");
  }
  return context;
}
