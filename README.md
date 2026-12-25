# Investigator

Call of Cthulhu 7e character creation roller. Offline PWA, live at https://coc.compassrosesystems.com

- `src/rules.ts`: the 7e rules, pure and tested (formulas, age effects, derived values)
- `src/dice/`: `sim.ts` physics (in a worker), `shapes.ts` geometry, `meshes.ts` look, `tray.ts` playback
- `src/tip.ts`: the explanation shown on hover or tap; its content comes from `explain` in the rules
- `src/main.ts`: state, sheet and roll sequence

Results come from `crypto.getRandomValues`. The physics only decides how the dice move; each die is
turned within its own symmetry so the rolled value is the face that lands up.

## Commands

- `npm run dev`, `npm test`, `npm run build`
- `node scripts/behaviour.mjs <url>`: functional checks in headless Chrome
- `node scripts/shots.mjs <url> <folder> [case]`: screenshots

## Deploy

Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/deploy.yml`.

Infrastructure is Terraform with local, untracked state:

- `infra/github`: this repository and its Pages site. `GITHUB_TOKEN=$(gh auth token) terraform apply`
- `infra/dns`: the `coc` record, in a zone hosted at Hostinger. Needs `TF_VAR_hostinger_api_token`
