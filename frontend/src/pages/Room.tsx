import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { useSocket } from "../../context/SocketProvider";
import peer from "../../service/peer";
import axios from "axios";
import { VideoIcon, Play, Pause, SkipForward } from "lucide-react";
import { useState, useRef, useEffect, useCallback } from "react";
import { toast } from "sonner";
import ReactPlayer from 'react-player';
import { useLocation, useNavigate } from "react-router-dom";

type Message = {
    text: string;
    time: string;
    sender: 'user' | 'remote';
};

interface User {
    id: string;
    name: string;
    email: string;
}

function Room() {
    const location = useLocation();
    const { token } = location.state || {};

    useEffect(() => {
        if (token) {
            localStorage.setItem('token', token);
            console.log("Token saved to localStorage:", token);
        }
    }, [token]);

    const [isPlaying, setIsPlaying] = useState(false);
    const [isStart, setIsStart] = useState(false);
    const [ispeer, setIspeer] = useState(true)
    const [message, setMessage] = useState("");
    const [remoteUser, setRemoteUser] = useState<{ id: string, email: string } | null>(null);
    const [waiting, setWaiting] = useState(true);
    const navigate = useNavigate()
    const [messages, setMessages] = useState<Message[]>([
        { text: "Hey! How are you?", time: "10:30 AM", sender: 'remote' },
        { text: "I'm good, thanks! Ready for the chat?", time: "10:31 AM", sender: 'user' },
        { text: "Yes, let's start!", time: "10:31 AM", sender: 'remote' },
        { text: "Great! I have some ideas to discuss", time: "10:32 AM", sender: 'user' },
    ]);
    const [user, setUser] = useState<User|null>(null);
    const [myStream, setMyStream] = useState<MediaStream | null>(null);
    const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const socket = useSocket();
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };
    useEffect(() => {
        scrollToBottom();
    }, [messages]);
    const getCurrentUser = useCallback(async () => {
        const storedToken = localStorage.getItem('token');
        const user = await axios.get("http://localhost:3000/api/v1/users/get", {
            headers: {
                Authorization: `Bearer ${storedToken}`,
            },
            withCredentials: true,
        });
        if (!user.data.success) {
            toast.error("try again");
            navigate("/login");
            return;
        }
        setUser(user.data.user);
    }, []);
    useEffect(() => {
        getCurrentUser();
    }, []);
    const handleSendMessage = (e: React.FormEvent) => {
        e.preventDefault();
        if (message.trim()) {
            const userMessage: Message = {
                text: message,
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                sender: 'user'
            };
            setMessages(prev => [...prev, userMessage]);
            setMessage("");

            setTimeout(() => {
                const responses = [
                    "That's interesting!",
                    "Could you explain more?",
                    "I see what you mean",
                    "Let me think about that",
                    "Sounds good to me"
                ];
                const randomResponse = responses[Math.floor(Math.random() * responses.length)];
                const remoteMessage: Message = {
                    text: randomResponse,
                    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    sender: 'remote'
                };
                setMessages(prev => [...prev, remoteMessage]);
            }, 1000);
        }
    };
    useEffect(() => {
        console.log("User updated:", user);
    }, [user]);
    interface HandleStartStopEvent extends React.MouseEvent<HTMLButtonElement> {}
    const handleStartStop = (e: HandleStartStopEvent) => {
        e.preventDefault();
        if (!user) {
            console.error("User is undefined. Cannot proceed with start/stop action.");
            return;
        }
        if (isStart) {
            socket?.emit("user:disconnect", user);
            setIsStart(false);
        } else {
            socket?.emit("add:queue", user);
        }
    };
    interface HandleSkipEvent extends React.MouseEvent<HTMLButtonElement> {}
    const handleSkip = (e: HandleSkipEvent) => {
        e.preventDefault();
        console.log("Skipped to next");
    };
    const handleNewPair = useCallback(({ id, email, room, num }: { id: string, email: string, room: string, num: number }) => {
        console.log("step 3 done new pair with remote user", id, email, room, num);
        let existingNum = localStorage.getItem("num");
        if (!existingNum) {
            localStorage.setItem("num", num.toString());
        }
        const newRemoteUser = { id, email };
        setRemoteUser(newRemoteUser);
        socket?.emit("room:join", { room, remoteUser:newRemoteUser, email: user?.email, peerEmail: email, num: existingNum ? parseInt(existingNum) : num });
        // handleCallUser(1, newRemoteUser);
    }, [socket, user]);
    
    const handleAddUser = useCallback(({ email, socketId }: { email: string, socketId: string }) => {
        // setSocketUser({ email, socketId });
        console.log("step 2 done adding user",email,socketId)
        socket?.emit("find:pair", {email});
    }, [socket]);

    const handleRoomJoin = useCallback(() => {
        console.log("step 4 done room join")
    }, []);
    
    const handleCallUser = useCallback(async (num: number, remoteUser: { id: string; email: string } | null) => {
        console.log("step 5 done call user", num, remoteUser);
        if (num === 1 && remoteUser) {
            console.log("Calling user...");
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: true,
                });
                // create a offer and set in caller local description and send to receiver
                const offer = await peer.getOffer();
                socket?.emit("user:call", { to: remoteUser.id, offer });
                setMyStream(stream);
                setIspeer(false)
            } catch (error) {
                console.error("Error accessing media devices:", error);
                if ((error as any).name === "NotReadableError") {
                    const createMockStream = () => {
                        const canvas = document.createElement("canvas");
                        canvas.width = 640;
                        canvas.height = 480;
                        // Draw something on the canvas
                        const ctx = canvas.getContext("2d");
                        if (ctx) {
                            ctx.fillStyle = "green";
                            ctx.fillRect(0, 0, canvas.width, canvas.height);
                            ctx.fillStyle = "white";
                            ctx.font = "30px Arial";
                            ctx.fillText("Mock Stream", 50, 50);
                        }
                        // Get the video track from the canvas
                        const videoTrack = canvas.captureStream().getVideoTracks()[0];
                        // Create an audio track with silence
                        const audioContext = new AudioContext();
                        const oscillator = audioContext.createOscillator();
                        const dst = audioContext.createMediaStreamDestination();
                        oscillator.connect(dst);
                        oscillator.start();
                        const audioTrack = dst.stream.getAudioTracks()[0];
                        // Combine video and audio tracks into a MediaStream
                        return new MediaStream([videoTrack, audioTrack]);
                    };
                    const mockStream = createMockStream();
                    const offer = await peer.getOffer();
                    socket?.emit("user:call", { to: remoteUser.id, offer });
                    setIspeer(false);
                    setMyStream(mockStream);
                    console.log("Your camera or microphone is already in use by another application.");
                } else {
                    alert("Failed to access your camera or microphone. Please check permissions.");
                }
            }
        }
    }, [socket]);
    const handleUserJoin = useCallback(({  message, participants,num,remoteUser} : { message: string, participants: string[],num:number,remoteUser:{id:string,email:string} }) => {
        console.log("step 5 done user join", message, participants,num);
        console.log("num",num)  
        handleCallUser(num,remoteUser);
    }, [handleCallUser]);
    useEffect(() => {
        const peerConnection = peer.getPeer();
    
        if (peerConnection) {
            peerConnection.ontrack = (event) => {
                console.log("Receiving remote stream:", event.streams[0]);
                setRemoteStream(event.streams[0]); // Save remote stream for UI
            };
        }
    }, []);
    
    const handleIncommingCall = useCallback(
        async ({ id, offer, email }: { id: string; offer: RTCSessionDescriptionInit; email: string }) => {
            console.log("step 6 done incoming call", id, offer, email);
            setRemoteUser({ id, email });
            try {
                if (peer?.getPeer()?.signalingState !== "stable") {
                    console.warn("PeerConnection is not stable. Cannot set remote description.");
                    return;
                }
    
                // Create a mock MediaStream for testing
                const createMockStream = () => {
                    const canvas = document.createElement("canvas");
                    canvas.width = 640;
                    canvas.height = 480;
    
                    const ctx = canvas.getContext("2d");
                    if (ctx) {
                        ctx.fillStyle = "green";
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                        ctx.fillStyle = "white";
                        ctx.font = "30px Arial";
                        ctx.fillText("Mock Stream", 50, 50);
                    }
    
                    const videoTrack = canvas.captureStream().getVideoTracks()[0];
    
                    const audioContext = new AudioContext();
                    const oscillator = audioContext.createOscillator();
                    const dst = audioContext.createMediaStreamDestination();
                    oscillator.connect(dst);
                    oscillator.start();
                    const audioTrack = dst.stream.getAudioTracks()[0];
    
                    return new MediaStream([videoTrack, audioTrack]);
                };
    
                console.log(`Incoming Call`, id, email, offer);
                const ans = await peer.getAnswer(offer);
                const mockStream = createMockStream();
                console.log("mockStream", mockStream);
    
                setMyStream(mockStream); // This will trigger sendStreams when myStream is set
                console.log("Generated answer SDP:", ans);
    
                socket?.emit("call:accepted", { to: id, ans });
                setIspeer(false);
            } catch (error) {
                console.error("Error handling incoming call:", error);
            }
        },
        [socket]
    );

    const sendStreams = useCallback(() => {
        if (!myStream) {
            console.warn("myStream is null. Cannot send tracks.");
            return;
        }
    
        const peerConnection = peer.getPeer();
        if (!peerConnection) {
            console.warn("PeerConnection is not available.");
            return;
        }
    
        for (const track of myStream.getTracks()) {
            // Check if the track is already added
            const senders = peerConnection.getSenders();
            const trackAlreadyAdded = senders.some(sender => sender.track === track);
    
            if (!trackAlreadyAdded) {
                peerConnection.addTrack(track, myStream);
            } else {
                console.warn(`Track already added: ${track.kind}`);
            }
        }
    }, [myStream]);
    
    
    const handleCallAccepted = useCallback(
        async ({ id, ans, email }: { id: string; ans: RTCSessionDescriptionInit; email: string }) => {
            console.log("Step 7: Call accepted", id, ans, email);
    
            try {
                const signalingState = peer.getPeer()?.signalingState;
                console.log("Current signaling state:", signalingState);
    
                if (signalingState !== "have-local-offer") {
                    console.warn(
                        "Cannot set local description. Expected signaling state 'have-local-offer', got:",
                        signalingState
                    );
                    return;
                }
    
                // Set the remote description
                await peer.setLocalDescription(new RTCSessionDescription(ans));
    
                console.log("Call accepted and remote description set successfully:", id, email);
                console.log("Local Description:", peer.getPeer()?.localDescription);
                console.log("Remote Description:", peer.getPeer()?.remoteDescription);
                negoFn()
                setIspeer(false);
                // getTracks();
            } catch (error) {
                console.error("Error handling call accepted:", error);
            }
        },
        [sendStreams, myStream]
    );
    
    const handleNegoNeeded = useCallback(async () => {
        console.log("step 88 done negotiation needed");
    
        // Ensure peer connection is valid and get offer
        const offer = await peer.getOffer();
        console.log("Offer", offer);
    
        // Emit the negotiation needed event
        socket?.emit("peer:negotiation:needed", { offer, to: remoteUser?.id });
    }, [remoteUser, socket]);
    
    const negoFn = useCallback(async () => {
        const peerConnection = peer.getPeer();
    
        console.log("peerConnection", peerConnection);
    
        // Ensure peerConnection exists and has localDescription
        if (peerConnection && peerConnection.localDescription) {
            console.log("step 8 done negotiation needed");
    
            // Add the 'negotiationneeded' event listener
            peerConnection.addEventListener("negotiationneeded", ()=>handleNegoNeeded());
            handleNegoNeeded()
        } else {
            console.log("peerConnection or localDescription not ready yet");
        }
    
        // Cleanup: Remove the event listener when no longer needed
        return () => {
            const peerConnection = peer.getPeer();
            if (peerConnection && peerConnection.localDescription) {
                console.log("Removing negotiationneeded listener");
                peerConnection.removeEventListener("negotiationneeded", ()=>handleNegoNeeded());
            }
        };
    }, [handleNegoNeeded]);
    
    useEffect(() => {
        // Run the negotiation function on mount
        const cleanupPromise = negoFn();
    
        // Cleanup the event listener when the component unmounts or dependencies change
        return () => {
            cleanupPromise.then(cleanup => cleanup());
        };
    }, [negoFn]);
    

    const handleNegoNeedIncomming = useCallback(
        async ({ id, offer, email }: { id: string; offer: RTCSessionDescriptionInit; email: string }) => {
            console.log("step 9 done negotiation incom needed");
            const ans = await peer.getAnswer(offer);
            console.log(email)
            socket?.emit("peer:negotiation:done", { to: id, ans });
            console.log("my stream",myStream)
            sendStreams()
        },
        [socket,myStream]
    );

    const handlePairWaiting = useCallback(({email}:{email:string}) => {
        if(ispeer){
            console.log("pair waiting",ispeer);
            setTimeout(() => {
                if(ispeer) socket?.emit("find:pair", {email});
            }, 5000);
        }
    },[ispeer])

    const handleNegoNeedFinal = useCallback(async ({ ans }: { ans: RTCSessionDescriptionInit }) => {
        console.log("step 10 done negotiation final");
        await peer.setLocalDescription(ans);
        socket?.emit("peer:negotiation:final:done", { to: remoteUser?.id });
        sendStreams();
        setIsPlaying(true);
    }, [ sendStreams, remoteUser]);
    const getTracks = useCallback(() => {
        const peerConnection = peer.getPeer();
        if (peerConnection) {
            console.log("PeerConnection found:", peerConnection);

            // peerConnection.onconnectionstatechange = () => {
            //     console.log("Connection state changed:", peerConnection.connectionState);
            // };

            // peerConnection.onsignalingstatechange = () => {
            //     console.log("Signaling state changed:", peerConnection.signalingState);
            // };

            // Use addEventListener for the "track" event
            peerConnection.addEventListener("track", (ev: RTCTrackEvent) => {
                const [remoteStream] = ev.streams; // Destructure the first stream from ev.streams array
                console.log("Received remote stream via track event:", remoteStream);
                if (remoteStream) {
                    setRemoteStream(remoteStream); // Update state with the remote stream
                }
            });
        }
        else {
            console.warn("PeerConnection not available.");
        }
    }, [peer]);
    useEffect(() => {
        console.log("Remote Stream:", remoteStream);
        if (remoteStream) {
            remoteStream.getTracks().forEach((track) =>
                console.log(`Track kind: ${track.kind}, enabled: ${track.enabled}`)
            );
        }
    }, [remoteStream]);
    
    useEffect(() => {
        getTracks()
    }, [getTracks]);

    useEffect(() => {
        if (myStream) {
            console.log("My Stream Details:");
            console.log("ID:", myStream.id);
            console.log("Active:", myStream.active);
            console.log("Tracks:");
            myStream.getTracks().forEach((track) => {
                console.log(`Track Kind: ${track.kind}`);
                console.log(`Track ID: ${track.id}`);
                console.log(`Track Enabled: ${track.enabled}`);
                console.log(`Track Muted: ${track.muted}`);
                console.log(`Track ReadyState: ${track.readyState}`);
                console.log(`Settings:`, track.getSettings());
                console.log(`Capabilities:`, track.getCapabilities());
            });
        } else {
            console.log("No My Stream available.");
        }
    }, [myStream]);
    
    useEffect(() => {
        if (remoteStream) {
            console.log("Remote Stream Details:");
            console.log("ID:", remoteStream.id);
            console.log("Active:", remoteStream.active);
            console.log("Tracks:");
            remoteStream.getTracks().forEach((track) => {
                console.log(`Track Kind: ${track.kind}`);
                console.log(`Track ID: ${track.id}`);
                console.log(`Track Enabled: ${track.enabled}`);
                console.log(`Track Muted: ${track.muted}`);
                console.log(`Track ReadyState: ${track.readyState}`);
                console.log(`Settings:`, track.getSettings());
                console.log(`Capabilities:`, track.getCapabilities());
            });
        } else {
            console.log("No Remote Stream available.");
        }
    }, [remoteStream]);
    

    const handleNegoFinalDone = useCallback(() => {
        console.log("step 12 done negotiation final done");
        setIsPlaying(true);
    }, []);

    useEffect(() => {
        socket?.on("pair:found", handleNewPair);
        socket?.on("pair:waiting", handlePairWaiting);
        socket?.on("user:added", handleAddUser);
        socket?.on("room:join:success", handleUserJoin);
        socket?.on("user:joined", handleRoomJoin);
        socket?.on("incomming:call", handleIncommingCall);
        socket?.on("call:accepted", handleCallAccepted);
        socket?.on("peer:negotiation:needed", handleNegoNeedIncomming);
        socket?.on("peer:negotiation:final", handleNegoNeedFinal);
        socket?.on("peer:negotiation:final:done", handleNegoFinalDone);
        // socket?.on("call:accepted:urs", handleUrCallAccepted);
        return () => {
            socket?.off("pair:found", handleNewPair);
            socket?.off("pair:waiting", handlePairWaiting);
            socket?.off("user:added", handleAddUser);
            socket?.off("room:join:success",handleUserJoin );
            socket?.off("user:joined",handleRoomJoin);
            socket?.off("incomming:call", handleIncommingCall);
            socket?.off("call:accepted", handleCallAccepted);
            socket?.off("peer:negotiation:needed", handleNegoNeedIncomming);
            socket?.off("peer:negotiation:final", handleNegoNeedFinal);
            socket?.off("peer:negotiation:final:done", handleNegoFinalDone);
            // socket?.off("call:accepted:urs", handleUrCallAccepted);
        };
    }, [socket, handleNewPair, handleAddUser, setWaiting, handleRoomJoin, handleUserJoin,handlePairWaiting]);
    return (
        <div className="h-screen bg-gradient-to-b from-black to-zinc-900">
            <div className="h-screen max-w-7xl mx-auto grid grid-cols-2 gap-4 p-4">
                {/* Video and Controls */}
                <div className="grid grid-rows-[0.83fr_0.17fr] gap-4">
                    {/* Remote Video */}
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative">
                        <div className="absolute top-2 left-2 px-3 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full">
                            Remote User
                        </div>
                        <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                            {remoteStream ? (
                                <video
                                ref={(video) => {
                                    if (video) {
                                        video.srcObject = remoteStream; // Assign the MediaStream directly
                                        video.play().catch((err) =>
                                            console.error("Error playing video:", err)
                                        );
                                    }
                                }}
                                autoPlay
                                muted={false}
                                width="100%"
                                height="100%"
                                />
                            ) : (
                                <>
                                <VideoIcon className="h-40 w-40 text-zinc-700" />
                                <h1>{waiting}</h1>
                                <h1>{remoteStream ? "Stream available" : "No stream"}</h1>
                                </>
                            )}
                        </div>
                    </div>
                    {/* Controls */}
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden">
                        <div className="flex items-center justify-center space-x-4 h-full">
                        <Button 
                            className={`relative group h-14 px-8 overflow-hidden transition-all duration-300 ${
                            isStart ? 'bg-red-600 hover:bg-red-700' : 'bg-[#00E8FF] hover:bg-[#00E8FF]/80'
                            } text-white rounded-full`}
                            onClick={handleStartStop}
                        >
                                <div className="relative flex items-center space-x-2">
                                    {isPlaying ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}
                                    <span className="text-lg">{isPlaying ? 'Stop' : 'Start'}</span>
                                </div>
                            <div className="absolute inset-0 h-full w-full bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                            </Button>
            
                        <Button 
                            className={`relative group h-14 px-8 bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white rounded-full overflow-hidden ${!isStart?"cursor-not-allowed":""}`}
                            onClick={handleSkip}
                            disabled={!isStart}
                        >
                                <div className="relative flex items-center space-x-2">
                                    <SkipForward className="h-6 w-6" />
                                    <span className="text-lg">Skip</span>
                                </div>
                            <div className="absolute inset-0 h-full w-full bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                            </Button>
                        </div>
                    </div>
                </div>
                {/* Your Video and Chat */}
                <div className="grid grid-rows-[0.60fr_0.40fr] gap-4">
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative">
                        <div className="absolute top-2 left-2 px-3 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full">
                            You
                        </div>
                        <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                            {myStream  ? (
                                <video
                                ref={(video) => {
                                    if (video) {
                                        video.srcObject = myStream; // Assign the MediaStream directly
                                        video.play().catch((err) =>
                                            console.error("Error playing video:", err)
                                        );
                                    }
                                }}
                                muted={false}
                                autoPlay
                                width="100%"
                                height="100%"
                                />
                            ) : (
                                <>
                                <VideoIcon className="h-40 w-40 text-zinc-700" />
                                </>
                            )}
                        </div>
                    </div>
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden flex flex-col">
                        <div className="flex-1 p-4 overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
                            <div className="space-y-4">
                                {messages.map((msg, index) => (
                        <div
                            key={index}
                            className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                        >
                            <div
                            className={`p-3 rounded-lg max-w-[80%] break-words ${
                                msg.sender === 'user'
                                ? 'bg-[#00E8FF] text-white rounded-tr-none'
                                : 'bg-zinc-800 text-white rounded-tl-none'
                            }`}
                            >
                                            {msg.text}
                                        </div>
                                        <span className="text-xs text-zinc-500 mt-1">{msg.time}</span>
                                    </div>
                                ))}
                                <div ref={messagesEndRef} />
                            </div>
                        </div>
                        <form onSubmit={handleSendMessage} className="p-4 border-t border-zinc-800">
                            <div className="flex space-x-2">
                        <Input
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Type a message..."
                        className={`bg-zinc-800 border-zinc-700 text-white ${!isStart?"cursor-not-allowed":""}`}
                        disabled={!isStart}
                        />
                        <Button type="submit" className={`bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white px-6 ${!isStart?"cursor-not-allowed":""}`} disabled={!isStart}>
                                    Send
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Room;
