const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
  },
});

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// In-memory stores (demo only)
const phoneToOtp = new Map();
const socketIdToUser = new Map();

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// Request OTP (demo: we just return it in response; in real life, send via SMS)
app.post('/api/request-otp', (req, res) => {
  const { phone } = req.body || {};
  if (!phone || typeof phone !== 'string') {
    return res.status(400).json({ error: 'Phone is required' });
  }
  const otp = generateOtp();
  phoneToOtp.set(phone, { otp, expiresAt: Date.now() + 2 * 60 * 1000 });
  console.log(`[OTP] ${phone} -> ${otp}`);
  // For demo purposes only, return OTP in the response
  return res.json({ success: true, otp });
});

// Verify OTP
app.post('/api/verify-otp', (req, res) => {
  const { phone, otp } = req.body || {};
  const entry = phoneToOtp.get(phone);
  if (!entry) {
    return res.status(400).json({ error: 'No OTP requested' });
  }
  if (Date.now() > entry.expiresAt) {
    phoneToOtp.delete(phone);
    return res.status(400).json({ error: 'OTP expired' });
  }
  if (entry.otp !== otp) {
    return res.status(400).json({ error: 'Invalid OTP' });
  }
  phoneToOtp.delete(phone);
  // issue a simple demo token (NOT secure)
  const token = Buffer.from(`${phone}|${Date.now()}`).toString('base64');
  return res.json({ success: true, token, phone });
});

// Simple in-memory room per pair of users (by phone) for demo
function getRoomId(phoneA, phoneB) {
  return [phoneA, phoneB].sort().join('::');
}

io.on('connection', (socket) => {
  console.log('socket connected', socket.id);

  socket.on('auth:login', ({ token, phone }) => {
    try {
      const decoded = Buffer.from(token, 'base64').toString('utf8');
      const [tokenPhone] = decoded.split('|');
      if (tokenPhone !== phone) {
        socket.emit('auth:error', { error: 'Invalid token' });
        return;
      }
      socketIdToUser.set(socket.id, { phone });
      socket.emit('auth:ok', { phone });
    } catch (e) {
      socket.emit('auth:error', { error: 'Auth failed' });
    }
  });

  socket.on('chat:join', ({ withPhone }) => {
    const user = socketIdToUser.get(socket.id);
    if (!user) {
      socket.emit('auth:error', { error: 'Not authenticated' });
      return;
    }
    const room = getRoomId(user.phone, withPhone);
    socket.join(room);
    socket.emit('chat:joined', { room, withPhone });
  });

  socket.on('chat:message', ({ room, text }) => {
    const user = socketIdToUser.get(socket.id);
    if (!user) {
      socket.emit('auth:error', { error: 'Not authenticated' });
      return;
    }
    if (!room || typeof text !== 'string' || !text.trim()) return;
    const message = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      from: user.phone,
      text: text.trim(),
      at: Date.now(),
    };
    io.to(room).emit('chat:message', message);
  });

  socket.on('disconnect', () => {
    socketIdToUser.delete(socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

