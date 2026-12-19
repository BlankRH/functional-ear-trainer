# Functional Ear Trainer

A lightweight, mobile-friendly progressive web app for functional ear training, interval recognition, and chord-quality recognition.

**[Open the app](https://functional-ear-trainer-omega.vercel.app/)**

## Features

- Scale-degree training with harmonic context and free listening.
- Interval and chord quizzes with customizable question pools and playback styles.
- Same-root audition of answer options after submitting an answer.
- Real piano samples and synthesized instruments.
- Local practice statistics and PWA support.

## Development

No build step or npm dependencies are required. From the repository root, start any static server and open the printed URL, e.g.:

- `node serve.mjs` (Node 18+, no dependencies; optional port: `node serve.mjs 8080`), or
- `python3 -m http.server 8000`

The production app is hosted on Vercel.

`node test/ui-probe.mjs` runs a headless Chrome/Edge check of the page controls (play/replay label, target note only, resolve, zh/en switching, tension and reference-chord modes, free-listen tabs and chord root ranges). It needs no dependencies beyond an installed Chrome or Edge (set `CHROME_PATH` to override the browser).

## License

Application source code: [MIT](LICENSE). Third-party piano recordings have their own license; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
