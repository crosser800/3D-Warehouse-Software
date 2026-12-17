import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { AuthProvider } from "./auth/AuthContext";
import { startStockRetention } from "./data/inventorySettings";

startStockRetention();

if (typeof navigator !== "undefined" && /android/i.test(navigator.userAgent)) {
  document.documentElement.dataset.platform = "android";
  if ("__TAURI_INTERNALS__" in window) {
    document.documentElement.dataset.edgeToEdge = "true";
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);
