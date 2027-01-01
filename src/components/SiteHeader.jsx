import { useEffect, useRef, useState } from "react";

import HashLink from "./HashLink.jsx";

/**
 * BetaNYC's blue bar: wordmark, site name, the tabs, and a Menu button on a
 * narrow screen. Same markup and behavior as the header in
 * public/whats-changed.html, where public/betanyc/nav.js runs the button.
 * It is state here because React draws the bar after nav.js would have looked
 * for it.
 *
 * The tabs are links, so one can be opened in a new tab; a plain click goes
 * through `onTab`, which keeps the filters.
 */
export default function SiteHeader({ tabs, current, onTab }) {
  const [open, setOpen] = useState(false);
  const barRef = useRef(null);
  const buttonRef = useRef(null);

  // A click that lands on nothing focusable moves no focus, so blur alone would
  // leave the menu open over the page.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !barRef.current?.contains(e.target) && setOpen(false);
    const wide = window.matchMedia("(min-width: 782px)");
    const onWide = (e) => e.matches && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    wide.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  const go = (view) => {
    setOpen(false);
    onTab(view);
  };
  const base = import.meta.env.BASE_URL;

  return (
    <header
      className="site-bar js"
      ref={barRef}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        buttonRef.current?.focus();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !barRef.current.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <div className="wrap">
        <HashLink className="home" href={base} onOpen={() => go("browse")}>
          <img
            src={`${base}betanyc/betanyc-wordmark-white.svg`}
            alt="BetaNYC"
            width="78"
            height="26"
          />
          <span>Executive Orders</span>
        </HashLink>
        <button
          className="menu-btn"
          type="button"
          ref={buttonRef}
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20">
            <path d="M2 4h16M2 10h16M2 16h16" stroke="currentColor" strokeWidth="2" />
          </svg>
          Menu
        </button>
        <nav id="site-menu" aria-label="Site" className={open ? "open" : undefined}>
          <ul>
            {tabs.map(([view, label]) => (
              <li key={view}>
                <HashLink
                  href={view === "browse" ? base : `${base}#view=${view}`}
                  aria-current={current === view ? "page" : undefined}
                  onOpen={() => go(view)}
                >
                  {label}
                </HashLink>
              </li>
            ))}
            <li>
              <a href={`${base}whats-changed.html`}>{"What's changed"}</a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
