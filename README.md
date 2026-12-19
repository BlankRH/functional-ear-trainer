# Functional Ear Trainer

A lightweight, mobile-friendly progressive web app for functional ear training, interval recognition, and chord-quality recognition.

**[Open the app](https://functional-ear-trainer-omega.vercel.app/)**

## Features

- Scale-degree training with harmonic context and free listening.
- Interval and chord quizzes with customizable question pools and playback styles.
- Same-root audition of answer options after submitting an answer.
- Real piano samples and synthesized instruments.
- Local practice statistics and PWA support.

## Running locally

No build step or npm dependencies are required. Serve the repository root with any static file server, then open the printed URL in your browser.

### Node (included, no dependencies)

Requires Node.js 18+.

```sh
node serve.mjs
# -> Functional Ear Trainer: http://localhost:8000/  (Ctrl+C to stop)
```

Use a different port by passing it as an argument:

```sh
node serve.mjs 8080
# -> http://localhost:8080/
```

Alternatively, set the `PORT` environment variable:

```sh
PORT=8080 node serve.mjs            # macOS/Linux
$env:PORT = 8080; node serve.mjs    # Windows PowerShell
```

`serve.mjs` listens on `127.0.0.1`, serves files from the repository root, and disables browser caching for local development. Stop it with `Ctrl+C`.

### Python (alternative)

```sh
python3 -m http.server 8000
# Windows: py -m http.server 8000
```

Then open <http://localhost:8000/> in your browser.

### Production

The production app is hosted on Vercel.

## Testing

`node test/ui-probe.mjs` runs a headless Chrome/Edge check of the page controls (play/replay label, target note only, resolve, zh/en switching, tension and reference-chord modes, free-listen tabs, chord root ranges, review triads, and chord-pool stats). It needs no dependencies beyond an installed Chrome or Edge (set `CHROME_PATH` to override the browser).

## License

Application source code: [MIT](LICENSE). Third-party piano recordings have their own license; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
