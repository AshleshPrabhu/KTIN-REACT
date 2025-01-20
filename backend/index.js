import dotenv from 'dotenv';
import http from 'http';
import { app } from './src/app.js';
import { Server } from "socket.io";
import Queue from "bull";
dotenv.config({ path: './.env' });

// Create a queue for handling users
const userQueue = new Queue("user-queue", process.env.REDIS_URL);

// Maps for managing users
const emailToSocketIdMap = new Map();
const socketidToEmailMap = new Map();

const server = http.createServer(app);
const io = new Server(server, {
    pingTimeout: 60000,
    cors: {
        origin: "*"
    },
});
io.on("connection", (socket) => {
    console.log(`Socket Connected: ${socket.id}`);
    socket.on("error", (err) => {
        console.error(`Socket Error: ${err.message}`);
    });

    // Add to queue
    socket.on("add:queue", async(data) => {
        console.log("data",data)
        const { email } = data;
        // console.log("email",email)
        emailToSocketIdMap.set(email, socket.id);
        socketidToEmailMap.set(socket.id, email);
        userQueue.add({ email, socketId: socket.id });
        socket.emit("user:added", { email, socketId: socket.id });
    });

    // Find a pair
    socket.on("find:pair", async (data) => {
        const { email } = data;
        console.log(email)
        const jobs = await userQueue.getWaiting(); // Fetch all waiting jobs
        const pair = jobs.find((job) => job.data.email !== email);
        console.log("p",pair)
        if (pair) {
        const currentUser = jobs.find((job) => job.data.email === email);
        if (currentUser) {
            await pair.remove();
            await currentUser.remove();

            // Notify both users about their pair
            io.to(pair.data.socketId).emit("pair:found", {
            email: currentUser.data.email,
            id: currentUser.data.socketId,
            });
            io.to(currentUser.data.socketId).emit("pair:found", {
            email: pair.data.email,
            id: pair.data.socketId,
            });
            console.log(`Paired ${currentUser.data.email} with ${pair.data.email}`);
        }
        } else {
        // Notify the user they are waiting for a pair
        socket.emit("pair:waiting", { message: "Waiting for a pair..." });
        console.log(`${email} is waiting for a pair.`);
        }
    });

    // Room join logic
    socket.on("room:join", (data) => {
        const { room, email, peerEmail } = data;
        socket.join(room);
        io.to(room).emit("user:joined", {
        message: `${email} and ${peerEmail} have joined room ${room}`,
        participants: [email, peerEmail],
        });
        socket.emit("room:join:success", {
            room,
            peerEmail,
        });
        console.log(`${email} has joined room ${room} with ${peerEmail}`);
    });

    // Handle WebRTC signaling events
    socket.on("user:call", ({ to, offer }) => {
        io.to(to).emit("incomming:call", {
        id: socket.id,
        offer,
        email: socketidToEmailMap.get(socket.id),
        });
    });

    socket.on("call:accepted", ({ to, ans }) => {
        io.to(to).emit("call:accepted", {
        id: socket.id,
        ans,
        email: socketidToEmailMap.get(socket.id),
        });
    });

    socket.on("peer:negotiation:needed", ({ to, offer }) => {
        io.to(to).emit("peer:negotiation:needed", {
        id: socket.id,
        offer,
        email: socketidToEmailMap.get(socket.id),
        });
    });

    socket.on("peer:negotiation:done", ({ to, ans }) => {
        io.to(to).emit("peer:negotiation:final", {
        id: socket.id,
        ans,
        email: socketidToEmailMap.get(socket.id),
        });
    });

    // Handle disconnection
    socket.on("disconnect", () => {
        console.log(`Socket Disconnected: ${socket.id}`);
        const email = socketidToEmailMap.get(socket.id);
        if (email) {
            emailToSocketIdMap.delete(email);
            socketidToEmailMap.delete(socket.id);
        }
    });
});
server.listen(process.env.PORT || 3000, () => {
    console.log(`Server is running at port ${process.env.PORT || 8000}`);
});
