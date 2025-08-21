const $ = (sel) => document.querySelector(sel);
const authSection = $('#auth');
const chatSection = $('#chat');
const requestForm = $('#requestForm');
const verifyForm = $('#verifyForm');
const phoneInput = $('#phoneInput');
const otpInput = $('#otpInput');
const otpHint = $('#otpHint');
const authError = $('#authError');
const mePhoneEl = $('#mePhone');
const friendForm = $('#friendForm');
const friendInput = $('#friendInput');
const logoutBtn = $('#logoutBtn');
const messagesEl = $('#messages');
const messageForm = $('#messageForm');
const messageInput = $('#messageInput');
const roomInfo = $('#roomInfo');

let socket;
let auth = { token: null, phone: null };
let currentRoom = null;
let chattingWith = null;

function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }
function appendMessage({ from, text, at }) {
  const li = document.createElement('li');
  li.className = from === auth.phone ? 'me' : 'other';
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = `${from === auth.phone ? 'You' : from} • ${new Date(at).toLocaleTimeString()}`;
  li.appendChild(bubble);
  li.appendChild(meta);
  messagesEl.appendChild(li);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function post(url, data) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(json.error || 'Request failed');
  return json;
}

function connectSocket() {
  socket = io();
  socket.on('connect', () => {
    if (auth.token && auth.phone) {
      socket.emit('auth:login', { token: auth.token, phone: auth.phone });
    }
  });
  socket.on('auth:ok', () => {});
  socket.on('auth:error', (e) => { authError.textContent = e.error || 'Auth error'; });
  socket.on('chat:joined', ({ room, withPhone }) => {
    currentRoom = room; chattingWith = withPhone;
    roomInfo.textContent = `Chatting with ${withPhone}`;
    show(roomInfo); show(messageForm);
    messagesEl.innerHTML = '';
  });
  socket.on('chat:message', (msg) => appendMessage(msg));
}

requestForm.addEventListener('submit', async (e) => {
  e.preventDefault(); authError.textContent = '';
  try {
    const phone = phoneInput.value.trim();
    const { otp } = await post('/api/request-otp', { phone });
    hide(requestForm); show(verifyForm);
    otpHint.textContent = `Demo OTP: ${otp}`; // demo only
  } catch (err) { authError.textContent = err.message; }
});

verifyForm.addEventListener('submit', async (e) => {
  e.preventDefault(); authError.textContent = '';
  try {
    const phone = phoneInput.value.trim();
    const otp = otpInput.value.trim();
    const { token, phone: verifiedPhone } = await post('/api/verify-otp', { phone, otp });
    auth = { token, phone: verifiedPhone };
    mePhoneEl.textContent = `Logged in as ${verifiedPhone}`;
    hide(authSection); show(chatSection);
    connectSocket();
    socket.emit('auth:login', { token, phone: verifiedPhone });
  } catch (err) { authError.textContent = err.message; }
});

friendForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const withPhone = friendInput.value.trim();
  if (!withPhone) return;
  socket.emit('chat:join', { withPhone });
});

messageForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !currentRoom) return;
  socket.emit('chat:message', { room: currentRoom, text });
  messageInput.value = '';
});

logoutBtn.addEventListener('click', () => {
  auth = { token: null, phone: null };
  currentRoom = null; chattingWith = null;
  messagesEl.innerHTML = '';
  hide(chatSection); show(authSection);
  show(requestForm); hide(verifyForm);
  otpHint.textContent = '';
  if (socket) socket.disconnect();
});

