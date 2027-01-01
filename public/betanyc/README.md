# BetaNYC look: shared files

Used by the app (`index.html`) and by `whats-changed.html`, which is a plain file with no build step.
Vite copies this folder into the site as is.

| File                                   | From                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nysds/1.24.0/`                        | `@nysds/styles@1.24.0` `dist/nysds.min.css`, unchanged (sha384 `CKHQUlO2Qrp9OxHPgGYTsBxWjhe+m4CRICyOtTm5KaveJKrk1dv/6U1mq+81V1z+`). Tokens only: no components, no fonts. |
| `nav.js`, the wordmarks, `favicon.svg` | [BetaNYC/betanyc-pages-template](https://github.com/BetaNYC/betanyc-pages-template), unchanged, by way of `nyc-charter-laws-rules` `site/template/`                       |
| `fonts.css`, `fonts/`                  | `nyc-charter-laws-rules` `site/assets/`, unchanged. Poppins and Roboto, served from this site.                                                                            |
| `site.css`                             | This repo. Every color, the header, the footer. Header and footer rules follow the template's `site.css`.                                                                 |

Never add the State's header, footer, logo or fonts: those are for official NYS sites.
The BetaNYC logos are BetaNYC's marks and are not covered by this repo's license.
