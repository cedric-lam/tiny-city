# Tech

TypeScript (strict), Three.js r187, Vite, Vitest, npm. Plain DOM for the UI, no framework. No image, model or font files: everything is built from code.

| Command | Purpose |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Dev server at http://localhost:5173 |
| `npm run build` | Type-check and build to `dist/` |
| `npm test` | Logic tests |

Conventions: ES modules, 2-space indent, double quotes, semicolons. Tunable numbers live in `src/game/config.ts` or `src/render/config.ts`. Dark UI, never bright white.

In the sandbox, background processes die when the command ends, so start the dev server and the headless check in the same command.
