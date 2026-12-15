import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { EventLedgerProvider } from "./contexts/EventLedgerContext";
import "../public/css/style.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <EventLedgerProvider>
      <App />
    </EventLedgerProvider>
  </React.StrictMode>
);
