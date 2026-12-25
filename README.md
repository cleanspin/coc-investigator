# Investigator

Call of Cthulhu 7e character creation roller. Offline PWA, live at https://coc.compassrosesystems.com

- `src/rules.ts`: the 7e rules, pure and tested (formulas, age effects, derived values)
- `src/skills.ts`: occupations, skill bases and point spending, also pure and tested; `src/skillsView.ts` draws them, `src/jobs.ts` describes each occupation
- `src/roster.ts`: the current sheet and saved investigators, in localStorage
- `src/dice/`: `sim.ts` physics (in a worker), `shapes.ts` geometry, `meshes.ts` look, `tray.ts` playback
- `src/dial.ts`: the age dial, a native scroller under a fixed needle
- `src/tip.ts`: the explanation shown on hover or tap; its content comes from `explain` in the rules
- `src/sheet.ts`: what goes in each box of the printable sheet; `src/paper.ts` and `src/paper.css` lay it out as two A4 pages, arranged like the game's 1920s sheet but with our own drawing
- `src/main.ts`: state, sheet and roll sequence

Results come from `crypto.getRandomValues`. The physics only decides how the dice move; each die is
turned within its own symmetry so the rolled value is the face that lands up.

## Commands

- `npm run dev`, `npm test`, `npm run build`
- `node scripts/behaviour.mjs <url>`: functional checks in headless Chrome
- `node scripts/shots.mjs <url> <folder> [case]`: screenshots

## Deploy

Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/deploy.yml`.

The repository and its Pages site are Terraform in `infra/github` (local, untracked state):
`GITHUB_TOKEN=$(gh auth token) terraform apply`

DNS for compassrosesystems.com is managed by hand at Hostinger. This app needs one record there:
`coc CNAME cleanspin.github.io`

## Credits

Occupation drawings are by Delapouite, Lorc, Quoting and Skoll, from
[game-icons.net](https://game-icons.net), licensed
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). `scripts/art.mjs` picks them and prints who drew them.
