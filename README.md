# House designer

Browser 3D house designer. Set a plot, draw walls, furnish rooms, get rule and AI help, then walk the model.

This is a visualization tool, not a permit drawing.

## Run

```bash
npm install
npm run dev
```

## Test

```bash
npx vitest run
```

## AI

Copy `.env.example` to `.env` and set `OPENAI_API_KEY` if you want the hosted helper to add a note. Without a key, rule suggestions still work.

## Host

Deployed on Vercel. Set `OPENAI_API_KEY` in the Vercel project env if you want the hosted helper to add a note.
