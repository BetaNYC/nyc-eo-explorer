/**
 * The footer on every view. This is a single-page app, so one footer in App is
 * on every page of it. The What's changed page is a plain file in public/, whose
 * list is built from WHATS-CHANGED.md by scripts/whats_changed.py and whose
 * header and footer are copies of these; BASE_URL keeps the links right under
 * the GitHub Pages subpath (/nyc-eo-explorer/) and at "/" in dev.
 *
 * The blue wordmark is unreadable on the dark footer, so dark gets the white one.
 */
export default function SiteFooter() {
  const base = import.meta.env.BASE_URL;
  return (
    <footer className="site-footer">
      <div className="wrap">
        <picture>
          <source
            media="(prefers-color-scheme: dark)"
            srcSet={`${base}betanyc/betanyc-wordmark-white.svg`}
          />
          <img
            className="wordmark"
            src={`${base}betanyc/betanyc-wordmark-blue.svg`}
            alt="BetaNYC"
            width="90"
            height="30"
          />
        </picture>
        <p>
          <strong>NYC Executive Orders</strong> is built by{" "}
          <a href="https://beta.nyc">BetaNYC</a>, a project of the Fund for the City of New
          York.
        </p>
        <ul className="links">
          <li>
            <a href={`${base}whats-changed.html`}>{"What's changed"}</a>
          </li>
          <li>
            <a href="https://github.com/BetaNYC/nyc-eo-explorer">Source code on GitHub</a>
          </li>
          <li>
            <a href="https://github.com/BetaNYC/nyc-eo-explorer/issues">
              Found a mistake? Tell us
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
