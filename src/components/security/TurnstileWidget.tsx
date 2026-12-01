import { useEffect, useRef, useState } from "react";
import { isTurnstileEnabled, TURNSTILE_SCRIPT_URL } from "../../lib/turnstileContract";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: "light" | "dark" | "auto";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        }
      ) => string;
      remove?: (widgetId: string) => void;
      reset?: (widgetId: string) => void;
    };
  }
}

interface TurnstileWidgetProps {
  onTokenChange: (token: string | null) => void;
  action?: string;
  actionLabel?: string;
  resetSignal?: number;
}

/**
 * Widget Cloudflare Turnstile compatível com a CSP enforced do Portal SEMEAR
 * (`script-src`, `connect-src` e `frame-src` já autorizam `https://challenges.cloudflare.com`).
 */
export function TurnstileWidget({ onTokenChange, action, actionLabel = "envio do formulário", resetSignal = 0 }: TurnstileWidgetProps) {
  const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || "";
  const enabled = isTurnstileEnabled(siteKey);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<string>(
    enabled
      ? "Verificação anti-abuso Cloudflare Turnstile carregando..."
      : "Proteção Cloudflare Turnstile preparada neste formulário (ativada quando VITE_TURNSTILE_SITE_KEY estiver configurada no ambiente)."
  );

  useEffect(() => {
    if (!enabled) {
      onTokenChange(null);
      return;
    }

    let cancelled = false;
    let widgetId: string | null = null;

    function mountWidget() {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        theme: "light",
        callback: (token) => {
          if (!cancelled) {
            onTokenChange(token);
            setStatus(`Verificação anti-abuso concluída para ${actionLabel}.`);
          }
        },
        "expired-callback": () => {
          if (!cancelled) {
            onTokenChange(null);
            setStatus("Verificação expirada; confirme novamente antes de enviar.");
          }
        },
        "error-callback": () => {
          if (!cancelled) {
            onTokenChange(null);
            setStatus("Não foi possível carregar o desafio Turnstile neste navegador.");
          }
        },
      });
    }

    if (window.turnstile) {
      mountWidget();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT_URL}"]`);
      if (existing) {
        existing.addEventListener("load", mountWidget, { once: true });
      } else {
        const script = document.createElement("script");
        script.src = TURNSTILE_SCRIPT_URL;
        script.async = true;
        script.defer = true;
        script.addEventListener("load", mountWidget, { once: true });
        script.addEventListener("error", () => {
          if (!cancelled) setStatus("Falha ao carregar script Cloudflare Turnstile.");
        });
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile?.remove) {
        window.turnstile.remove(widgetId);
      }
    };
  }, [enabled, siteKey, action, onTokenChange, actionLabel, resetSignal]);

  return (
    <div
      data-turnstile-enabled={enabled ? "true" : "false"}
      className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs text-slate-800"
    >
      <p className="font-bold text-slate-900">Verificação anti-abuso (Cloudflare Turnstile)</p>
      {enabled && <div ref={containerRef} className="mt-2 min-h-[65px]" />}
      <p role="status" aria-live="polite" className="mt-1 text-slate-700">
        {status}
      </p>
    </div>
  );
}
