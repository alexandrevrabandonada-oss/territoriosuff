import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";

import { useInstallPrompt } from "../hooks/useInstallPrompt";

const primaryLinks = [
  { href: "/", label: "Início" },
  { href: "/ambiente", label: "Ambiente" },
  { href: "/territorios", label: "Territórios" },
  { href: "/saude", label: "Saúde" },
  { href: "/conhecimento", label: "Conhecimento" },
  { href: "/participacao", label: "Participação" }
];

const moreLinks = [
  { href: "/atlas", label: "Atlas Vivo" },
  { href: "/buscar", label: "Buscar" },
  { href: "/transparencia", label: "Transparência" },
  { href: "/governanca", label: "Governança" },
  { href: "/sobre", label: "Sobre o SEMEAR" },
  { href: "/investigacao", label: "Caderno de investigação" },
  { href: "/status", label: "Status operacional" }
];

const mobileGroups = [
  {
    label: "Áreas do observatório",
    links: [
      { href: "/", label: "Início" },
      { href: "/atlas", label: "Atlas Vivo (Explorar e Perguntar)" },
      { href: "/ambiente", label: "Ambiente (Ar e Clima)" },
      { href: "/territorios", label: "Territórios e Bairros" },
      { href: "/saude", label: "Saúde Coletiva" },
      { href: "/conhecimento", label: "Conhecimento e Estudos" },
      { href: "/participacao", label: "Participação Popular" }
    ]
  },
  {
    label: "Acesso rápido",
    links: [
      { href: "/buscar", label: "Buscar" },
      { href: "/qualidade-ar/inea", label: "Radar oficial INEA" },
      { href: "/mapa", label: "Mapa interativo" },
      { href: "/relatorios", label: "Relatórios e notas" },
      { href: "/investigacao", label: "Caderno de investigação" }
    ]
  },
  {
    label: "Institucional",
    links: [
      { href: "/transparencia", label: "Transparência" },
      { href: "/governanca", label: "Governança" },
      { href: "/sobre", label: "Sobre o projeto" },
      { href: "/privacidade-lgpd", label: "Privacidade e LGPD" },
      { href: "/status", label: "Status operacional" }
    ]
  }
];

function isPrimaryAreaActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/ambiente") {
    return (
      pathname.startsWith("/ambiente") ||
      pathname.startsWith("/qualidade-ar") ||
      pathname.startsWith("/dados")
    );
  }
  if (href === "/territorios") {
    return pathname.startsWith("/territorios") || pathname.startsWith("/mapa");
  }
  if (href === "/saude") {
    return pathname.startsWith("/saude");
  }
  if (href === "/conhecimento") {
    return (
      pathname.startsWith("/conhecimento") ||
      pathname.startsWith("/relatorios") ||
      pathname.startsWith("/acervo") ||
      pathname.startsWith("/investigacao")
    );
  }
  if (href === "/participacao") {
    return (
      pathname.startsWith("/participacao") ||
      pathname.startsWith("/conversar") ||
      pathname.startsWith("/agenda") ||
      pathname.startsWith("/como-participar") ||
      pathname.startsWith("/inscricoes")
    );
  }
  return pathname.startsWith(href);
}

function shouldMatchMobileLinkExactly(href: string) {
  return href === "/" || href === "/qualidade-ar/inea" || href === "/acervo";
}

export function Navbar() {
  const { prompt, clearPrompt } = useInstallPrompt();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsMenuOpen(false);
    setIsMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMoreOpen) return;
    const closeMoreMenu = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setIsMoreOpen(false);
        return;
      }
      if (!moreMenuRef.current?.contains(event.target as Node)) setIsMoreOpen(false);
    };
    document.addEventListener("pointerdown", closeMoreMenu);
    window.addEventListener("keydown", closeMoreMenu);
    return () => {
      document.removeEventListener("pointerdown", closeMoreMenu);
      window.removeEventListener("keydown", closeMoreMenu);
    };
  }, [isMoreOpen]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = mobilePanelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.body.classList.add("site-nav-open");
    window.addEventListener("keydown", onKeyDown);
    requestAnimationFrame(() => {
      mobilePanelRef.current?.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus();
    });
    return () => {
      document.body.classList.remove("site-nav-open");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isMenuOpen]);

  const handleInstallClick = async () => {
    if (!prompt) {
      alert(
        "No iPhone ou iPad, abra este site no Safari, toque em Compartilhar e escolha Adicionar à Tela de Início. No Android, abra o menu do navegador e escolha Instalar aplicativo ou Adicionar à tela inicial."
      );
      return;
    }
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } finally {
      clearPrompt();
    }
  };

  return (
    <header id="site-navigation" className="site-topbar">
      <div className="site-topbar-inner">
        <Link to="/" className="site-brand" aria-label="SEMEAR - Início">
          <img
            src="/brand/uff-logo.svg"
            alt="Universidade Federal Fluminense"
            className="site-uff-logo"
            width="64"
            height="64"
          />
          <span aria-hidden="true" />
          <img
            src="/brand/semear-logo-oficial-256.png"
            alt="Projeto UFF SEMEAR"
            className="site-semear-logo"
            width="72"
            height="72"
          />
          <small>Observatório Público</small>
        </Link>

        <nav className="site-nav" aria-label="Navegação principal">
          {primaryLinks.map((link) => {
            const active = isPrimaryAreaActive(link.href, location.pathname);
            return (
              <NavLink
                key={link.href}
                to={link.href}
                end={link.href === "/"}
                className={active ? "is-active" : undefined}
              >
                {link.label}
              </NavLink>
            );
          })}
          <div
            ref={moreMenuRef}
            className={`site-nav-more ${
              moreLinks.some((link) => location.pathname.startsWith(link.href)) ? "is-active" : ""
            }`}
          >
            <button
              type="button"
              aria-expanded={isMoreOpen}
              aria-haspopup="menu"
              onClick={() => setIsMoreOpen((open) => !open)}
            >
              Mais
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {isMoreOpen ? (
              <div className="site-nav-more-panel" role="menu" aria-label="Mais áreas do portal">
                {moreLinks.map((link) => (
                  <NavLink key={link.href} to={link.href} role="menuitem">
                    {link.label}
                  </NavLink>
                ))}
              </div>
            ) : null}
          </div>
        </nav>

        <div className="site-actions">
          <Link to="/buscar" className="site-utility-link" aria-label="Buscar no portal SEMEAR">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
            </svg>
            <span>Buscar</span>
          </Link>
          <button
            className="site-utility-link"
            onClick={handleInstallClick}
            type="button"
            aria-label="Instalar aplicativo SEMEAR"
            title="Instalar versão offline (PWA)"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v10m0 0 4-4m-4 4-4-4M5 20h14" />
            </svg>
            <span className="sr-only xl:not-sr-only">App</span>
          </button>
        </div>

        <div className="site-mobile-controls">
          <Link
            to="/buscar"
            className="site-utility-link site-mobile-search"
            aria-label="Buscar no portal SEMEAR"
          >
            <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
            </svg>
            <span className="site-mobile-search-label">Buscar</span>
          </Link>

          <button
            ref={menuButtonRef}
            className="site-menu-button"
            onClick={() => setIsMenuOpen((open) => !open)}
            type="button"
            aria-expanded={isMenuOpen}
            aria-controls="mobile-navigation"
            aria-haspopup="dialog"
            aria-label={isMenuOpen ? "Fechar menu" : "Abrir menu"}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              {isMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18 18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <div
          ref={mobilePanelRef}
          className="site-mobile-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-navigation-title"
        >
          <nav id="mobile-navigation" className="site-mobile-nav" aria-label="Navegação móvel">
            <h2 id="mobile-navigation-title" className="sr-only">
              Menu de navegação
            </h2>
            {mobileGroups.map((group) => (
              <section key={group.label} className="site-mobile-group" aria-labelledby={`mobile-nav-${group.label}`}>
                <h2 id={`mobile-nav-${group.label}`}>{group.label}</h2>
                <div>
                  {group.links.map((link) => (
                    <NavLink
                      key={link.href}
                      to={link.href}
                      end={shouldMatchMobileLinkExactly(link.href)}
                      className={({ isActive }) => (isActive ? "is-active" : undefined)}
                    >
                      {link.label}
                    </NavLink>
                  ))}
                </div>
              </section>
            ))}
            <button
              className="site-mobile-install"
              onClick={handleInstallClick}
              type="button"
              aria-label="Instalar aplicativo SEMEAR"
            >
              Instalar aplicativo offline (PWA)
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
