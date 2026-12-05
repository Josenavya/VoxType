const express   = require('express');
const mongoose  = require('mongoose');
const cors      = require('cors');
const http      = require('http');
const WebSocket = require('ws');
require('dotenv').config();

const app    = express();
const server = http.createServer(app);

app.use(cors({ origin: '*' }));
app.use(express.json());

// ── HTTP Routes ───────────────────────────────────────────────
app.use('/api/customers',   require('./routes/customers'));
app.use('/api/measurements',require('./routes/measurements'));
app.use('/api/orders',      require('./routes/orders'));
app.use('/api/tailors',     require('./routes/tailors'));
app.use('/api/transcribe',  require('./routes/transcribe'));
app.get('/api/health', (_, res) => res.json({ status: 'ok' }));

// ── WebSocket — real-time Deepgram proxy ──────────────────────
const wss = new WebSocket.Server({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  if (req.url === '/ws/transcribe') {
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws));
  } else {
    socket.destroy();
  }
});

wss.on('connection', (clientWs) => {
  const key = process.env.DEEPGRAM_API_KEY;
  if (!key || key === 'your_deepgram_api_key_here') {
    clientWs.send(JSON.stringify({ error: 'DEEPGRAM_API_KEY not set in server/.env' }));
    clientWs.close();
    return;
  }

  // Connect to Deepgram Nova-2 real-time API
  const params = new URLSearchParams({
    model:           'nova-2',
    language:        'en-US',
    encoding:        'linear16',
    sample_rate:     '16000',
    channels:        '1',
    interim_results: 'true',
    smart_format:    'true',
    punctuate:       'true',
    numerals:        'true',
  });

  const dgWs = new WebSocket(
    `wss://api.deepgram.com/v1/listen?${params}`,
    { headers: { Authorization: `Token ${key}` } }
  );

  dgWs.on('open', () => {
    console.log('Deepgram connected');
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ type: 'ready' }));
    }
  });

  // Deepgram → client: forward transcripts
  dgWs.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'Results') {
        const alt = msg.channel?.alternatives?.[0];
        if (alt && clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({
            transcript: alt.transcript || '',
            isFinal:    msg.is_final,
          }));
        }
      }
    } catch (_) {}
  });

  // Client audio → Deepgram
  clientWs.on('message', (data) => {
    if (dgWs.readyState === WebSocket.OPEN) dgWs.send(data);
  });

  clientWs.on('close', () => {
    if (dgWs.readyState === WebSocket.OPEN) dgWs.close();
  });

  dgWs.on('close', () => {
    if (clientWs.readyState === WebSocket.OPEN) clientWs.close();
  });

  dgWs.on('error', (err) => {
    console.error('Deepgram error:', err.message);
    if (clientWs.readyState === WebSocket.OPEN) clientWs.close();
  });
});

// ── MongoDB + start ───────────────────────────────────────────
const PORT = process.env.PORT || 5000;
let MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/tailor_management';
if (MONGO_URI.includes('mongodb+srv') && !MONGO_URI.includes('/tailor_management')) {
  MONGO_URI = MONGO_URI.replace('/?', '/tailor_management?').replace(/\/$/, '/tailor_management');
}

const mongoOptions = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
};

if (MONGO_URI.startsWith('mongodb+srv://')) {
  mongoOptions.ssl = true;
  mongoOptions.tls = true;
  mongoOptions.tlsAllowInvalidCertificates = false;
}

mongoose
  .connect(MONGO_URI, mongoOptions)
  .then(() => {
    console.log('MongoDB connected');
    server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch(err => console.error('MongoDB connection error:', err));
