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

function generateRandomString(length = 15) {
    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+[]{}|;:,.<>?';
    let result = '';
    for (let i = 0; i < length; i++) {
        const randomIndex = Math.floor(Math.random() * characters.length);
        result += characters[randomIndex];
    }
    return result;
}

io.on("connection", (socket) => {
    console.log(`Socket Connected: ${socket.id}`);
    socket.on("error", (err) => {
        console.error(`Socket Error: ${err.message}`);
    });

    // Add to queue
    socket.on("add:queue", async (data) => {
        const { email } = data;
    
        // Check if the email already exists in the maps
        if (emailToSocketIdMap.has(email)) {
            const existingSocketId = emailToSocketIdMap.get(email);
    
            // Remove old mappings
            emailToSocketIdMap.delete(email);
            socketidToEmailMap.delete(existingSocketId);
    
            // Notify the previous socket (optional)
            io.to(existingSocketId).emit("user:removed", { email });
        }
    
        // Check if the email already exists in the queue
        const existingJobs = await userQueue.getJobs(["waiting", "active", "delayed", "paused"]);
        const existingJob = existingJobs.find(job => job?.data?.email === email);
    
        if (existingJob) {
            // Update job data if it already exists
            await existingJob.update({ email, socketId: socket.id });
    
            // Update the mappings
            emailToSocketIdMap.set(email, socket.id);
            socketidToEmailMap.set(socket.id, email);
    
            // Notify the client that the job was updated
            socket.emit("user:updated", { email, socketId: socket.id });
        } else {
            // Add new mappings
            emailToSocketIdMap.set(email, socket.id);
            socketidToEmailMap.set(socket.id, email);
    
            // Add user to the queue
            await userQueue.add({ email, socketId: socket.id });
    
            // Notify the client that the user was added
            socket.emit("user:added", { email, socketId: socket.id });
        }
    });
    

    // Find a pair
    socket.on("find:pair", async (data) => {
        const { email } = data;
        const jobs = await userQueue.getWaiting(); // Fetch all waiting jobs
        const pair = jobs.find((job) => job?.data?.email !== email);
        if (pair) {
            const currentUser = jobs.find((job) => job?.data?.email === email);
            if (currentUser) {
                const randomPick = Math.random() < 0.5 ? 0 : 1;
                // Notify both users about their pair
                const room = generateRandomString()
                io.to(pair.data.socketId).emit("pair:found", {
                    email: currentUser.data.email,
                    id: currentUser.data.socketId,
                    room: room,
                    num: randomPick==1?0:1,
                });
                io.to(currentUser.data.socketId).emit("pair:found", {
                    email: pair.data.email,
                    id: pair.data.socketId,
                    room: room,
                    num: randomPick,
                });
                await currentUser.remove();
                await pair.remove();
                console.log(`Paired ${currentUser.data.email} with ${pair.data.email}`);
            }
        } else {
            socket.emit("pair:waiting", { message: "Waiting for a pair..." ,email});
            console.log("waiting for a pair",email);
        }
    });

    // Room join logic
    socket.on("room:join", (data) => {
        const { room, email, peerEmail, num ,remoteUser } = data;
        console.log("in room join",room,email,peerEmail,num,remoteUser);
        socket.join(room);
        socket.emit("room:join:success", {
            message: `${email} and ${peerEmail} have joined room ${room}`,
            participants: [email, peerEmail],
            num,
            remoteUser
        });
        io.to(room).emit("user:joined", {
            message: `${email} and ${peerEmail} have joined room ${room}`,
            participants: [email, peerEmail],
            num,
            remoteUser
        });
    });

    // Handle WebRTC signaling events
    socket.on("user:call", ({ to, offer }) => {
        console.log("user:call", to, offer,socketidToEmailMap.get(socket.id));
        io.to(to).emit("incomming:call", {
            id: socket.id,
            offer,
            email: socketidToEmailMap.get(socket.id),
        });
    });

    socket.on("call:accepted", ({ to, ans }) => {
        console.log("call:accepted", to, ans,socketidToEmailMap.get(socket.id));
        io.to(to).emit("call:accepted", {
            id: socket.id,
            ans,
            email: socketidToEmailMap.get(socket.id),
        });
        io.to(socket.id).emit("call:accepted:urs", {
            id: socket.id,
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

    socket.on("peer:negotiation:final:done", ({ to }) => {
        io.to(to).emit("peer:negotiation:final:done", {
            id: socket.id,
            email: socketidToEmailMap.get(socket.id),
        });
    })

    socket.on("error", async({email}) => {
        // Add new mappings
        emailToSocketIdMap.set(email, socket.id);
        socketidToEmailMap.set(socket.id, email);
        // Add user to the queue
        await userQueue.add({ email, socketId: socket.id });
        const jobs = await userQueue.getWaiting(); // Fetch all waiting jobs
        const pair = jobs.find((job) => job.data.email !== email);
        if (pair) {
            const currentUser = jobs.find((job) => job.data.email === email);
            if (currentUser) {
                const randomPick = Math.random() < 0.5 ? 0 : 1;
                // Notify both users about their pair
                const room = generateRandomString()
                io.to(pair.data.socketId).emit("pair:found", {
                    email: currentUser.data.email,
                    id: currentUser.data.socketId,
                    room: room,
                    num: randomPick==1?0:1,
                });
                io.to(currentUser.data.socketId).emit("pair:found", {
                    email: pair.data.email,
                    id: pair.data.socketId,
                    room: room,
                    num: randomPick,
                });
                await currentUser.remove();
                await pair.remove();
                console.log(`Paired ${currentUser.data.email} with ${pair.data.email}`);
            }
        } else {
            socket.emit("pair:waiting", { message: "Waiting for a pair..." });
        }
    }); 
    

    // Handle disconnection
    socket.on("disconnect", async() => {
        const email = socketidToEmailMap.get(socket.id);
        if (email) {
            emailToSocketIdMap.delete(email);
            socketidToEmailMap.delete(socket.id);
            const waitingJobs = await userQueue.getWaiting(); // Get all waiting jobs
            for (const job of waitingJobs) {
                if (job.data.email === email) { // Match job by email
                    await job.remove(); // Remove the job
                }
            }
        }
    });
});

server.listen(process.env.PORT || 3000, () => {
    console.log(`Server is running at port ${process.env.PORT || 8000}`);
});
