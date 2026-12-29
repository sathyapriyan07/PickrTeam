# Design: The20twenty

The locked system for the T20 archive. The token source is `src/tokens.css`; routes share the Sport material and vary through their data composition.

## System
- Genre: editorial
- Shape of the first page: app screen
- Theme: Sport
- Axes: light/display-condensed/chromatic-volt · posture: restrained

## Tokens
`src/tokens.css` is the source of truth.
- Cool paper and blue-black ink, with Volt reserved for primary action and selected state.
- Saira Condensed 800 for headings and statement figures; Albert Sans for copy and labels; JetBrains Mono for scores, dates, codes and live figures.
- 4px corners, hairline row rules, a heavier 2px section rule, no card shadows.
- `src/index.css` maps the theme roles into shadcn and Tailwind utilities.

## Controls
- Primary: Volt fill · 4px · 40px minimum height.
- Secondary: ink outline · 4px · 40px minimum height.

## Motion
- Character: still. Changes communicate state in place; reduced motion removes transitions.

## Routes
Home, players, player detail, teams, team detail, leagues, league detail, results, result year, match scorecard, downloader, sign-in, and admin remain available. Each page keeps its current data calls, controls and route behavior.
