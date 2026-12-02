import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import { BUILD_INFO } from "./lib/buildVersion";
import { runDevContrastAudit } from "./lib/contrastAudit";
import { initObservability } from "./lib/observability";
import "./index.css";
import "leaflet/dist/leaflet.css";
import "./styles/design-tokens.css";
import "./styles/atlas-system.css";
import "./styles/home.css";

document.documentElement.dataset.semearBuild = BUILD_INFO.buildId;

function activateDeferredStylesheets() {
  document.querySelectorAll<HTMLLinkElement>('link[data-deferred-stylesheet="true"]').forEach((stylesheet) => {
    const href = stylesheet.dataset.href;
    if (href) stylesheet.href = href;
    stylesheet.rel = "stylesheet";
    stylesheet.removeAttribute("as");
    stylesheet.removeAttribute("data-deferred-stylesheet");
    stylesheet.removeAttribute("data-href");
  });
}

if (document.querySelector('link[data-deferred-stylesheet="true"]')) {
  if (document.readyState === "complete" || document.readyState === "interactive") {
    activateDeferredStylesheets();
  } else {
    window.requestAnimationFrame(activateDeferredStylesheets);
  }
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let controllerChanged = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // Reload once only when upgrading from a previous Service Worker (never hijack a clean first install).
    if (!hadController || controllerChanged) return;
    controllerChanged = true;
    try {
      const storageKey = "semear:sw-reloaded-build";
      if (window.sessionStorage.getItem(storageKey) !== BUILD_INFO.buildId) {
        window.sessionStorage.setItem(storageKey, BUILD_INFO.buildId);
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
}

initObservability();
runDevContrastAudit();

if (import.meta.env.PROD) {
  const loadVitals = () => {
    void import("./lib/webVitals").then(({ initWebVitals }) => initWebVitals());
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(loadVitals, { timeout: 3000 });
  } else {
    globalThis.setTimeout(loadVitals, 1500);
  }
}

const root = document.getElementById("root") as HTMLElement;

function HydrationReady({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    root.dataset.hydrated = "true";
  }, []);

  return children;
}

const application = (
  <React.StrictMode>
    <BrowserRouter>
      <HydrationReady>
        <App />
      </HydrationReady>
    </BrowserRouter>
  </React.StrictMode>
);

const normalizePath = (path: string) => path.replace(/\/+$/, "") || "/";

// SPA fallback can serve the Home document for a different URL.
if (root.dataset.prerenderedPath === normalizePath(window.location.pathname) && root.hasChildNodes()) {
  ReactDOM.hydrateRoot(root, application);
} else {
  ReactDOM.createRoot(root).render(application);
}
