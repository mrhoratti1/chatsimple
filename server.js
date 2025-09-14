const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const messageHistory = [];

app.use(express.static(path.join(__dirname, 'public')));

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Send existing chat history
  socket.emit('message history', messageHistory);

  // Send list of other peers
  const peers = Array.from(io.sockets.sockets.keys()).filter(id => id !== socket.id);
  socket.emit('peers', { peers });

  // Notify others of new peer
  socket.broadcast.emit('new-peer', { peerId: socket.id });

  // Handle chat messages
  socket.on('chat message', (msg) => {
    if (!messageHistory.find(m => m.id === msg.id)) {
      messageHistory.push(msg);
      io.emit('chat message', msg);
    }
  });

  // WebRTC signaling
  socket.on('webrtc-offer', ({ to, offer }) => {
    io.to(to).emit('webrtc-offer', { from: socket.id, offer });
  });
  socket.on('webrtc-answer', ({ to, answer }) => {
    io.to(to).emit('webrtc-answer', { from: socket.id, answer });
  });
  socket.on('webrtc-ice-candidate', ({ to, candidate }) => {
    io.to(to).emit('webrtc-ice-candidate', { from: socket.id, candidate });
  });

  // Call signaling
  socket.on('start-call', () => {
    socket.broadcast.emit('incoming-call', { from: socket.id });
  });

  socket.on('accept-call', ({ to }) => {
    io.to(to).emit('call-accepted', { from: socket.id });

    // Send updated peer list to the accepting client
    const peers = Array.from(io.sockets.sockets.keys()).filter(id => id !== socket.id);
    socket.emit('peers', { peers });
  });

  socket.on('hang-up', () => {
    socket.broadcast.emit('peer-disconnected', { peerId: socket.id });
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    socket.broadcast.emit('peer-disconnected', { peerId: socket.id });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
