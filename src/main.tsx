import { StrictMode } from "react";
import "@fontsource-variable/inter";
import "leaflet/dist/leaflet.css";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { AppProvider } from "./context/AppContext";
import { AuthProvider } from "./context/AuthContext";
import { PlatformProvider } from "./context/PlatformContext";
import { AppErrorBoundary } from "./components/feedback/AppErrorBoundary";
import "./styles/variables.css";
import "./styles/globals.css";
import "./styles/enterprise.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AppErrorBoundary>
        <PlatformProvider>
          <AuthProvider>
            <AppProvider>
              <App />
            </AppProvider>
          </AuthProvider>
        </PlatformProvider>
      </AppErrorBoundary>
    </BrowserRouter>
  </StrictMode>,
);
