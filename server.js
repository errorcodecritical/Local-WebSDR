'use strict';
/**
 * server.js
 *
 * Architecture — nothing is proxied from the website:
 *
 *   [upstream WS] ──raw binary──► decoder.js ──Int16 PCM──► [browser /audio WS]
 *
 *   Browser loads public/index.html (local file only).
 *   Browser connects to ws://localhost:3000/audio and receives PCM + JSON control msgs.
 *   Browser renders audio with Web Audio API.
 *
 *   /control  POST  { freq, band, mode, lo, hi }  → tunes the upstream stream
 *   /status   GET   → JSON health check
 */

const express = require('express');
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const path = require('path');
const fs = require('fs');

const WebSDRDecoder = require('./decoder');

const PORT = 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const UPSTREAM = 'ws://websdr.ewi.utwente.nl:8901/~~stream';

// ─── Decoder ─────────────────────────────────────────────────────────────────
const decoder = new WebSDRDecoder(UPSTREAM);

let sampleRate = 8000;
let connected = false;

decoder.on('open', () => { connected = true; console.log('[decoder] upstream connected'); });
decoder.on('close', () => { connected = false; console.log('[decoder] upstream closed – retrying in 5s'); setTimeout(() => decoder.connect(), 5000); });
decoder.on('error', (e) => console.error('[decoder error]', e.message));
decoder.on('samplerate', (r) => { sampleRate = r; broadcast({ type: 'samplerate', samplerate: r }); });
decoder.on('smeter', (v) => broadcast({ type: 'smeter', value: v }));
decoder.on('mode', (m) => broadcast({ type: 'mode', mode: m }));
decoder.on('bandwidth', (bw) => broadcast({ type: 'bandwidth', bandwidth: bw }));

// Fan-out raw PCM (Float32Array) to every connected browser client
decoder.on('pcm', (f32) => {
    const buf = Buffer.from(f32.buffer);   // Float32Array → Buffer, no copy
    for (const ws of clients) {
        if (ws.readyState === WebSocket.OPEN) ws.send(buf, { binary: true });
    }
});

decoder.connect();

// Default tuning — sent once the upstream WS opens
decoder.once('open', () => {
    decoder.setparam('f=7100.000&band=0&lo=-2.7&hi=-0.3&mod=lsb&name=local');
});

// ─── Express ─────────────────────────────────────────────────────────────────
const app = express();
app.use(express.json());

app.use(express.static(PUBLIC_DIR, { index: false }));

app.get('/', (_req, res) => {
    const p = path.join(PUBLIC_DIR, 'index.html');
    fs.existsSync(p) ? res.sendFile(p) : res.status(404).send('public/index.html missing');
});

app.post('/control', (req, res) => {
    const { freq, band, mod, lo, hi, bandwidth } = req.body;
    const parts = [];
    if (freq != null) parts.push(`f=${parseFloat(freq).toFixed(3)}`);
    if (band != null) parts.push(`band=${parseInt(band)}`);
    if (mod != null) parts.push(`mod=${mod}`);
    if (lo != null) parts.push(`lo=${parseFloat(lo).toFixed(3)}`);
    if (hi != null) parts.push(`hi=${parseFloat(hi).toFixed(3)}`);
    if (parts.length) decoder.setparam(parts.join('&'));
    if (bandwidth != null) decoder.setBandwidth(parseInt(bandwidth));
    res.json({ ok: true });
});

app.get('/status', (_req, res) => {
    res.json({ connected, sampleRate, clients: clients.size });
});

// ─── HTTP + WebSocket ─────────────────────────────────────────────────────────
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/audio' });
const clients = new Set();

wss.on('connection', (ws, req) => {
    clients.add(ws);
    console.log('[audio ws] client connected', req.socket.remoteAddress, `(${clients.size} total)`);
    // Immediately tell the client what sample rate to use
    ws.send(JSON.stringify({ type: 'samplerate', samplerate: sampleRate }));
    ws.on('close', () => { clients.delete(ws); console.log('[audio ws] client disconnected'); });
    ws.on('error', () => clients.delete(ws));
});

function broadcast(obj) {
    const msg = JSON.stringify(obj);
    for (const ws of clients) {
        if (ws.readyState === WebSocket.OPEN) ws.send(msg);
    }
}

server.listen(PORT, () => {
    console.log(`\nWebSDR local → http://localhost:${PORT}`);
    console.log(`Audio WS     → ws://localhost:${PORT}/audio`);
    console.log(`Upstream     → ${UPSTREAM}\n`);
});
