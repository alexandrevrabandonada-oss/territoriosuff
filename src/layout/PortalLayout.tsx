import { type PropsWithChildren } from "react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { Footer } from "../components/Footer";
import { Navbar } from "../components/Navbar";
import { AccessibilityPreferences } from "../components/AccessibilityPreferences";
import { PortalContextStrip, PortalProvider } from "../contexts/PortalContext";
import { trackOfflineFallback } from "../lib/observability";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export function PortalLayout({ children }: PropsWithChildren) {
  const isOnline = useOnlineStatus();
  const location = useLocation();
  const wasOffline = useRef(false);
  const [reconnected, setReconnected] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      wasOffline.current = true;
      setReconnected(false);
      return;
    }
    if (!wasOffline.current) return;
    setReconnected(true);
    const timeout = window.setTimeout(() => {
      wasOffline.current = false;
      setReconnected(false);
    }, 5000);
    return () => window.clearTimeout(timeout);
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline) {
      trackOfflineFallback(location.pathname);
    }
  }, [isOnline, location.pathname]);

  return (
    <PortalProvider>
    <div className="portal-shell min-h-screen bg-bg-page">
      <div className="portal-ambient portal-ambient-a" aria-hidden="true" />
      <div className="portal-ambient portal-ambient-b" aria-hidden="true" />
      <div className="portal-grid" aria-hidden="true" />
      {/* Skip Link for keyboard navigation */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-brand-primary focus:px-6 focus:py-3 focus:text-base focus:font-bold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-primary"
      >
        Ir para o conteúdo principal
      </a>
      <a
        href="#site-navigation"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-20 focus:z-[100] focus:rounded-lg focus:bg-brand-primary focus:px-6 focus:py-3 focus:text-base focus:font-bold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-primary"
      >
        Ir para a navegação
      </a>
      <Navbar />
      <AccessibilityPreferences />
      <div role="status" aria-atomic="true" className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md">
        {!isOnline && <p className="rounded-lg border border-amber-600 bg-amber-50 px-3 py-2 text-sm leading-snug text-amber-950 shadow-md">
          <strong>Sem conexão.</strong> Você pode consultar o conteúdo já carregado.
        </p>}
        {isOnline && reconnected && <p className="rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-2 text-sm leading-snug text-emerald-950 shadow-md">
          Conexão restabelecida.
        </p>}
      </div>
      <main id="main-content" tabIndex={-1} className="portal-main mx-auto w-full max-w-7xl px-4 pb-0 pt-16 md:px-6 md:pt-20">
        <PortalContextStrip />
        {children}
      </main>
      <Footer />
    </div>
    </PortalProvider>
  );
}
