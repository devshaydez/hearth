# Hearth web app

TypeScript, no framework. `tsc` compiles `src/*.ts` to one script.

```
npm install
npm start        # builds into dist/ and serves it
npm run check    # type-check only
```

- `src/app.ts`: the interface and the simulated mode (add `?demo` to the address)
- `src/live.ts`: the live layer: reads the chain over JSON-RPC and signs with Adena
- `src/config.ts`: bot name, contract paths and URLs
- `src/styles.css`: all styling

Deploys to Vercel: `vercel.json` runs the build and serves `dist/`.
