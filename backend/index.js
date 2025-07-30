import dotenv from 'dotenv';
import http from 'http';
import { app } from './src/app.js';
import { Server } from "socket.io";
dotenv.config({ path: './.env' });

// Create a queue for handling users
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

// generate random room name string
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

    // socket error
    socket.on("error", (err) => {
        try {
            console.error(`Socket Error: ${err.message}`);
            const email = socketidToEmailMap.get(socket.id);
            if (email) {
                emailToSocketIdMap.delete(email);
                socketidToEmailMap.delete(socket.id);
            }
            userQueue.splice(userQueue.findIndex(job => job.socketId === socket.id), 1);
        } catch (error) {
            console.log("error occured")
        }
    });

    // socket disconnect
    // socket.on("disconnect", () => {
    //     try {
    //         console.log(`Socket Disconnected: ${socket.id}`);
    //         const email = socketidToEmailMap.get(socket.id);
    //         if (email) {
    //             emailToSocketIdMap.delete(email);
    //             socketidToEmailMap.delete(socket.id);
    //         }
    //         userQueue.splice(userQueue.findIndex(job => job.socketId === socket.id), 1);
    //     } catch (error) {
    //         console.log("error occured during disconnection")
    //     }
    // });

    // Add to queue
    socket.on("add:queue", async (data) => { 
        try {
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
            const existingJobIndex = userQueue.findIndex(job => job.email === email);
        
            if (existingJobIndex !== -1) {
        
                // Update job data if it already exists
                userQueue[existingJobIndex] = { email, socketId: socket.id };
        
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
                userQueue.push({ email, socketId: socket.id });
        
                // Notify the client that the user was added
                socket.emit("user:added", { email, socketId: socket.id});
            }
        } catch (error) {
            console.log("add queue error in backend",error)
        }
    });
    

    // Find a pair
    socket.on("find:pair", async (data) => {
        try {
            const { email } = data;
            console.log("Find pair request received for:", email);
            console.log("Current Queue:", userQueue);
    
            // Check if the user is already paired (not in queue)
            const currentUserIndex = userQueue.findIndex((job) => job.email === email);
            if (currentUserIndex === -1) {
                console.log(`${email} is already paired or not in the queue.`);
                return; // Ignore duplicate requests from already paired users
            }
    
            // Find a waiting pair (someone already in the queue but not the current user)
            const pairIndex = userQueue.findIndex((job) => job.email !== email);
    
            if (pairIndex !== -1) {
                // Pair found
                const pair = userQueue[pairIndex];
                const room = generateRandomString();
                const randomPick = Math.random() < 0.5 ? 0 : 1;
    
                // Remove both users from the queue
                userQueue.splice(currentUserIndex, 1); // Remove current user first
                userQueue.splice(pairIndex > currentUserIndex ? pairIndex - 1 : pairIndex, 1); // Adjust index
    
                // Notify both users about their pair
                io.to(pair.socketId).emit("pair:found", {
                    email,
                    id: socket.id,
                    room,
                    num: randomPick === 1 ? 0 : 1,
                });
    
                io.to(socket.id).emit("pair:found", {
                    email: pair.email,
                    id: pair.socketId,
                    room,
                    num: randomPick,
                });
    
                console.log(`Paired ${email} with ${pair.email}`);
            } else {
                // No pair found, keep the user in the queue
                console.log(`No pair found for ${email}, keeping in queue.`);
                socket.emit("pair:waiting", { message: "Waiting for a pair...", email });
            }
        } catch (error) {
            console.error("Error in find:pair event:", error);
            socket.emit("pair:error", { error: "Internal server error." });
        }
    });
    

    // Room join logic
    socket.on("room:join", (data) => {
        try {
            const { room, email, peerEmail, num ,remoteUser } = data;
            socket.join(room);
            socket.emit("room:join:success", {
                message: `${email} and ${peerEmail} have joined room ${room}`,
                participants: [email, peerEmail],
                num,
                remoteUser,
                room
            });
            io.to(room).emit("user:joined", {
                message: `${email} and ${peerEmail} have joined room ${room}`,
                participants: [email, peerEmail],
                num,
                remoteUser,
                room
            });
        } catch (error) {
            console.log("room join error", error);
        }
    });

    // Handle WebRTC signaling events

    // call from caller
    socket.on("user:call", ({ to, offer }) => {
        try {
            io.to(to).emit("incomming:call", {
                id: socket.id,
                offer,
                email: socketidToEmailMap.get(socket.id),
            });
        } catch (error) {
            console.log("user call error in backend",error)
        }
    });


    // call accept
    socket.on("call:accepted", ({ to, ans }) => {
        try {
            io.to(to).emit("call:accepted", {
                id: socket.id,
                ans,
                email: socketidToEmailMap.get(socket.id)
            });
            io.to(socket.id).emit("call:accepted:urs", {
                id: socket.id,
            });
        } catch (error) {
            console.log("call accept error in backend",error)
        }
    });


    // start of negotiation
    socket.on("peer:negotiation:needed", ({ to, offer }) => {
        try {
            io.to(to).emit("peer:negotiation:needed", {
                id: socket.id,
                offer,
                email: socketidToEmailMap.get(socket.id),
            });
        } catch (error) {
            console.log("peer negotiation error in backend", error)
        }
    });

    // negotiation completed
    socket.on("peer:negotiation:done", ({ to, ans }) => {
        try {
            io.to(to).emit("peer:negotiation:final", {
                id: socket.id,
                ans,
                email: socketidToEmailMap.get(socket.id),
            });
        } catch (error) {
            console.log("peer nego done error in backend",error)
        }
    });

    // final negotiation 
    socket.on("peer:negotiation:final:done", ({ to }) => {
        try {
            io.to(to).emit("peer:negotiation:final:done", {
                id: socket.id,
                email: socketidToEmailMap.get(socket.id),
            });
        } catch (error) {
            console.log("peer nego final error in backend ",error)
        }
    })

    socket.on("typing",({to})=>{
        if(to){
            io.to(to).emit("typing")
        }else{
            // handle error
        }
    })

    socket.on("notTyping",({to})=>{
        if(to){
            io.to(to).emit("notTyping")
        }else{
            // handle error
        }
    })

    socket.on("message:send", ({ to, message }) => {
        try {
            io.to(to).emit("message:receive", {
                message
            }); 
        } catch (error) {
            console.log("send message error in backend",error)
        }
    })

    // handle ice candidate
    socket.on("ice-candidate", ({ candidate, to }) => {
        try {
            socket.to(to).emit("ice-candidate", { candidate });
        } catch (error) {
            console.log("ice candidate error in backend",error)
        }
    });

    // skip call
    // socket.on("skip",({to,room})=>{
    //     console.log("skip call",to)
    //     const userEmail = socketidToEmailMap.get(socket.id);
    //     const remoteEmail = socketidToEmailMap.get(to);
    //     // find current user in queue
    //     const currentUserIndex = userQueue.findIndex((job) => job.email === userEmail);
    //     // find remote user in queue
    //     const remoteUserIndex = userQueue.findIndex((job) => job.email === remoteEmail);
    //     // if both are not there
    //     if (currentUserIndex === -1 && remoteUserIndex === -1) {
    //         // add both to queue -> not now
            
    //         // userQueue.push({ email: userEmail, socketId: socket.id });
    //         // userQueue.push({ email: remoteEmail, socketId: to });
    //         socket.emit("skip",{nflag:true,room})
    //         if(to){
    //             io.to(to).emit("skip",{nflag:true,room})
    //         }else{
    //             //handle error
    //         }
    //     }
    // })
    // skip call
    socket.on("skip", ({ to, room }) => {
        console.log("Skip call received for:", to, "in room:", room);
        
        try {
            const userEmail = socketidToEmailMap.get(socket.id);
            const remoteEmail = socketidToEmailMap.get(to);
            
            console.log("User emails:", userEmail, remoteEmail);
            
            // Find current user in queue
            const currentUserIndex = userQueue.findIndex((job) => job.email === userEmail);
            // Find remote user in queue  
            const remoteUserIndex = userQueue.findIndex((job) => job.email === remoteEmail);
            
            console.log("Queue indices:", currentUserIndex, remoteUserIndex);
            
            // If both are not in queue (which is expected during active call)
            if (currentUserIndex === -1 && remoteUserIndex === -1) {
                // Emit skip to both users
                socket.emit("skip", { room });
                
                if (to) {
                    io.to(to).emit("skip", { room });
                    console.log("Skip event sent to both users");
                } else {
                    console.log("Remote socket ID not found");
                }
            } else {
                console.log("One or both users still in queue, handling differently");
                // Handle case where users might still be in queue
                socket.emit("skip", { room });
                if (to) {
                    io.to(to).emit("skip", { room });
                }
            }
        } catch (error) {
            console.error("Error in skip handler:", error);
            socket.emit("error:call");
            if (to) {
                io.to(to).emit("error:call");
            }
        }
    });
    socket.on("leave:room",({room})=>{
        socket.leave(room)
    })
    
    // error during call
    socket.on("error:call", async({to}) => {
        socket.emit("error:call")
        if(to){
            io.to(to).emit("error:call")
        }else{
            //handle error
        }
    }); 

    // socket.on("browser:disconnect",async({remoteUser,room})=>{
    //     socket.leave(room)
    //     io.to(remoteUser.id).emit("skip")
    // })
    

    // // Handle disconnection
    // socket.on("disconnect:call", async({user,remote,room}) => {
    //     try {
    //         // remove the user from list but ig we should keep the remote user and make him continue
    //         // const userEmail = socketidToEmailMap.get(user);
    //         // const remoteEmail = socketidToEmailMap.get(remote);
    //         // console.log("diconnect:call",userEmail,remoteEmail)
    //         // if (userEmail && remoteEmail) {
    //             // console.log(`Removing pair ${userEmail} and ${remoteEmail} from queue`);
    //             // emailToSocketIdMap.delete(userEmail);
    //             // emailToSocketIdMap.delete(remoteEmail);
    //             // socketidToEmailMap.delete(user);
    //             // socketidToEmailMap.delete(remote);
    //             // console.log(user,remote,room,"yo")
    //             // await userQueue.remove({ email: user });
    //             const index = userQueue.findIndex(u => u.email === user);
    //             if (index !== -1) {
    //                 userQueue.splice(index, 1);
    //             }
    //             // await userQueue.remove({ email: remoteEmail });
    //             socket?.emit("disconnect:call")
    //             io.to(remote).emit("skip",{room})
    //         // }
    //     } catch (error) {
    //         console.log("disconnect call error in backend", error)
    //     }
    // });
    // Add this new event handler
    socket.on("browser:closing", ({ user, remote, room }) => {
        try {
            console.log(`Browser closing for user: ${user}, remote: ${remote}, room: ${room}`);
            
            // Remove user from queue if present
            const index = userQueue.findIndex(u => u.email === user);
            if (index !== -1) {
                userQueue.splice(index, 1);
                console.log(`Removed ${user} from queue due to browser close`);
            }
            
            // Notify remote user and trigger auto-skip
            if (remote) {
                io.to(remote).emit("user:disconnected:auto_skip", {
                    message: "Other user closed their browser",
                    room,
                    reason: "browser_close"
                });
                console.log(`Notified ${remote} about browser close`);
            }
            
            // Clean up room
            socket.leave(room);
            
        } catch (error) {
            console.log("Browser closing handler error:", error);
        }
    });

    // Update the existing disconnect handler to be more robust
    socket.on("disconnect", (reason) => {
        try {
            console.log(`Socket Disconnected: ${socket.id}, Reason: ${reason}`);
            const email = socketidToEmailMap.get(socket.id);
            
            if (email) {
                // Find if this user was in a room
                const rooms = [...socket.rooms];
                const room = rooms.find(r => r !== socket.id); // Find actual room (not socket id)
                
                if (room) {
                    console.log(`User ${email} disconnected from room ${room}, triggering auto-skip for other user`);
                    
                    // Notify other users in the room about disconnection and trigger skip
                    socket.to(room).emit("user:disconnected:auto_skip", {
                        email,
                        socketId: socket.id,
                        reason: reason || "disconnect",
                        room
                    });
                }
                
                // Clean up mappings
                emailToSocketIdMap.delete(email);
                socketidToEmailMap.delete(socket.id);
                
                // Remove from queue if present
                const queueIndex = userQueue.findIndex(job => job.socketId === socket.id);
                if (queueIndex !== -1) {
                    userQueue.splice(queueIndex, 1);
                    console.log(`Removed ${email} from queue due to disconnect`);
                }
            }
        } catch (error) {
            console.log("Error during disconnect cleanup:", error);
        }
    });

    // Update disconnect:call handler
    socket.on("disconnect:call", ({ user, remote, room, isReload = false, isStop = false }) => {
        try {
            console.log(`Disconnect call: ${user}, remote: ${remote}, room: ${room}, isReload: ${isReload}, isStop: ${isStop}`);
            
            // Remove from queue
            const index = userQueue.findIndex(u => u.email === user);
            if (index !== -1) {
                userQueue.splice(index, 1);
            }
            
            if (remote) {
                if (isReload) {
                    // Handle page reload - trigger auto-skip for other user
                    io.to(remote).emit("user:disconnected:auto_skip", { 
                        message: "Other user refreshed their page",
                        room,
                        reason: "reload"
                    });
                } else if (isStop) {
                    // Handle intentional stop - trigger auto-skip
                    io.to(remote).emit("user:disconnected:auto_skip", { 
                        message: "Other user stopped the call",
                        room,
                        reason: "stop" 
                    });
                } else {
                    // Handle unexpected disconnect - trigger auto-skip
                    io.to(remote).emit("user:disconnected:auto_skip", { 
                        message: "Other user disconnected unexpectedly", 
                        room,
                        reason: "disconnect"
                    });
                }
            }
            
            socket.emit("disconnect:call");
        } catch (error) {
            console.log("Disconnect call error in backend", error);
        }
    });
});

server.listen(process.env.PORT || 3000, () => {
    console.log(`Server is running at port ${process.env.PORT || 8000}`);
});
