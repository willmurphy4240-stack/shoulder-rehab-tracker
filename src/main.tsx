import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import "./index.css";
import App from "./App.tsx";
import { startCloud } from "./lib/cloud";

// Offline support: caches the app so it opens at the gym without signal.
registerSW({ immediate: true });

// Ask the browser to keep this site's data (iOS can otherwise clear it).
navigator.storage?.persist?.().catch(() => {});

startCloud();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
