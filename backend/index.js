import dotenv from 'dotenv';
import http from 'http';
import { app } from './src/app.js';
import { Server } from "socket.io";
import Queue from "bull";
dotenv.config({ path: './.env' });

// Create a queue for handling users
// const userQueue = new Queue("user-queue", process.env.REDIS_URL);
const userQueue = []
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
        console.log("Addqueue", email);
    
        // Check if the email already exists in the maps
        if (emailToSocketIdMap.has(email)) {
            const existingSocketId = emailToSocketIdMap.get(email);
            console.log("a");
    
            // Remove old mappings
            emailToSocketIdMap.delete(email);
            socketidToEmailMap.delete(existingSocketId);
    
            // Notify the previous socket (optional)
            io.to(existingSocketId).emit("user:removed", { email });
        }
    
        console.log("b");
    
        // Check if the email already exists in the queue
        const existingJobIndex = userQueue.findIndex(job => job.email === email);
    
        if (existingJobIndex !== -1) {
            console.log("c");
    
            // Update job data if it already exists
            userQueue[existingJobIndex] = { email, socketId: socket.id };
    
            // Update the mappings
            emailToSocketIdMap.set(email, socket.id);
            socketidToEmailMap.set(socket.id, email);
    
            // Notify the client that the job was updated
            socket.emit("user:updated", { email, socketId: socket.id });
        } else {
            console.log("d");
    
            // Add new mappings
            emailToSocketIdMap.set(email, socket.id);
            socketidToEmailMap.set(socket.id, email);
    
            // Add user to the queue
            userQueue.push({ email, socketId: socket.id });
    
            // Notify the client that the user was added
            socket.emit("user:added", { email, socketId: socket.id });
        }
    });
    

    // Find a pair
    socket.on("find:pair", async (data) => {
        try {
            const { email } = data;
            console.log("Find pair request received for:", email);
    
            // Find a waiting pair (someone already in the queue but not the current user)
            const pairIndex = userQueue.findIndex((job) => job.email !== email);
            const currentUserIndex = userQueue.findIndex((job) => job.email === email);
    
            if (pairIndex !== -1 && currentUserIndex !== -1) {
                const pair = userQueue[pairIndex];
                const currentUser = userQueue[currentUserIndex];
    
                const randomPick = Math.random() < 0.5 ? 0 : 1;
                const room = generateRandomString();
    
                // Notify both users about their pair
                io.to(pair.socketId).emit("pair:found", {
                    email: currentUser.email,
                    id: currentUser.socketId,
                    room,
                    num: randomPick === 1 ? 0 : 1,
                });
    
                io.to(currentUser.socketId).emit("pair:found", {
                    email: pair.email,
                    id: pair.socketId,
                    room,
                    num: randomPick,
                });
    
                // Remove both users from the queue after pairing
                userQueue.splice(currentUserIndex, 1); // Remove current user first
                userQueue.splice(pairIndex > currentUserIndex ? pairIndex - 1 : pairIndex, 1); // Adjust index if needed
    
                console.log(`Paired ${currentUser.email} with ${pair.email}`);
            } else {
                // Add user to queue if no pair found
                if (currentUserIndex === -1) {
                    userQueue.push({ email, socketId: socket.id });
                    console.log(`Added ${email} to waiting queue.`);
                }
                socket.emit("pair:waiting", { message: "Waiting for a pair...", email });
            }
        } catch (error) {
            console.error("Error in find:pair event:", error);
            socket.emit("pair:error", { error: "Internal server error." });
        }
    });

    // Room join logic
    socket.on("room:join", (data) => {
        const { room, email, peerEmail, num ,remoteUser } = data;
        console.log("room join",room,email,peerEmail,num,remoteUser);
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

    socket.on("typing",({room})=>{
        io.to(room).emit("typing")
    })

    socket.on("notTyping",({room})=>{
        io.to(room).emit("notTyping")
    })

    socket.on("message:send", ({ to, message }) => {
        io.to(to).emit("message:receive", {
            id: socket.id,
            message,
            email: socketidToEmailMap.get(socket.id),
        }); 
    })

    // socket.on("ice-candidate", (candidate) => {
    //     console.log("Forwarding ICE candidate:", candidate);
    //     socket.broadcast.emit("ice-candidate", candidate);
    // });
    socket.on("ice-candidate", ({ candidate, to }) => {
        console.log(`Forwarding ICE candidate to ${to}:`, candidate);
        socket.to(to).emit("ice-candidate", { candidate });
    });
    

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
