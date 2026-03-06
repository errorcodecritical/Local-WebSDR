# WebSDR Local

A local Node.js receiver interface for [websdr.ewi.utwente.nl](http://websdr.ewi.utwente.nl:8901/) with real-time audio decoding, FIR filtering, and bandwidth control.

## Features

- **Real-time audio decoding** — ADPCM/LPC decoder with µ-law decompression
- **FIR post-filter** — Mode-dependent frequency filtering (LSB, USB, AM, FM, CW)
- **Dynamic bandwidth control** — Adjust bandwidth (100–8000 Hz) with automatic mode-based defaults
- **Web Audio API playback** — Smooth browser-based audio output
- **S-meter display** — Signal strength monitoring
- **Local proxy architecture** — All DSP runs server-side, only audio streamed to browser

## Quick start

```bash
npm install
npm start  # Server runs on http://localhost:3000
```

Open your browser to `http://localhost:3000` to begin listening.

## Architecture

```
┌─ Upstream WebSocket ──► decoder.js ──┐
│  (binary stream)    (ADPCM/LPC, FIR) │
│                                       ├─► WebSocket /audio ──► Browser
│                                       │   (PCM audio)
│                                    /control ──► bandwidth/filtering changes
│
└─ HTTP /status ◄────────────────────── Server status & client count
```

## File layout

```
websdr-local/
├── server.js          ← Express HTTP + WebSocket server
├── decoder.js         ← WebSDR binary stream decoder
├── package.json       ← Dependencies
├── .gitignore         ← Git ignore rules
├── README.md          ← This file
└── public/
    └── index.html     ← UI (frequency, mode, volume, bandwidth, S-meter)
```

## Key endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/` | GET | Serve index.html |
| `/audio` | WS | Audio stream (PCM Float32) |
| `/control` | POST | Tune frequency, change mode, adjust bandwidth |
| `/status` | GET | Server status (clients, sample rate, connection) |

## Config

Edit `server.js`:
- `const PORT = 3000` — Server port
- `const UPSTREAM` — WebSDR upstream URL
- `decoder.setBandwidth(hz)` — Default bandwidth in Hz

## Installation & Development

```bash
# Clone the repo
git clone <repo-url>
cd websdr-local

# Install dependencies
npm install

# Start development server
npm start

# The server will output:
# WebSDR local → http://localhost:3000
# Audio WS     → ws://localhost:3000/audio
# Upstream     → ws://websdr.ewi.utwente.nl:8901/~~stream
```

## Browser support

- Chrome/Chromium 60+
- Firefox 55+
- Safari 11+
- Edge 79+

Requires Web Audio API support.

## Dependencies

- **express** — HTTP server
- **ws** — WebSocket implementation

See `package.json` for versions.

## License

Based on the original WebSDR architecture. All signal processing algorithms 
(ADPCM decoding, LPC, µ-law decompression, FIR filtering) are direct ports 
from the original websdr-sound.js implementation.
