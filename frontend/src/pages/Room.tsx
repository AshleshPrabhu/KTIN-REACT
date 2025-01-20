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

function generateRandomString(length = 15) {
    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+[]{}|;:,.<>?';
    let result = '';
    for (let i = 0; i < length; i++) {
        const randomIndex = Math.floor(Math.random() * characters.length);
        result += characters[randomIndex];
    }
    return result;
}


function Room() {
    const location = useLocation()
    const { token } = location.state || {};

    useEffect(() => {
        // If a token is received, set it to localStorage
        if (token) {
            localStorage.setItem('token', token);
            console.log("Token saved to localStorage:", token);
        }
    }, [token]); // Only run this effect when the token changes

    const [isPlaying, setIsPlaying] = useState(false);
    const [isStart, setIsStart] = useState(false);
    const [message, setMessage] = useState("");
    // const [socketUser, setSocketUser] = useState<{email:string,socketId:string}|null>(null);
    const [remoteUser, setRemoteUser] = useState<{id:string,email:string}|null>(null);
    const [waiting, setWaiting] = useState(false);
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
    console.log("Socket connection status:", socket ? "Connected" : "Not connected");
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const getCurrentUser = useCallback(async () => {
        // Retrieve token from localStorage
        const storedToken = localStorage.getItem('token');
    
        console.log("Token from localStorage:", storedToken);
        const user = await axios.get("http://localhost:3000/api/v1/users/get", {
            headers: {
                Authorization: `Bearer ${storedToken}`,
            },
            withCredentials: true, // Needed if token is stored in cookies
        });
        if (!user.data.success) {
            toast.error("try again");
            navigate("/login")
            return
        }
        console.log("rr",user.data)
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
        console.log("in handle start stop")
        console.log(socket)
        if (!user) {
            console.error("User is undefined. Cannot proceed with start/stop action.");
            return;
        }
        if (isStart) {
            console.log("a")
            console.log(socket)
            socket?.emit("user:disconnect", user);
            setIsStart(false);
        } else {
            console.log("b")
            console.log("user",user)
            console.log("Emitted 'add:queue' event with user:", user);
            socket?.emit("add:queue", user);
        }
    };

    interface HandleSkipEvent extends React.MouseEvent<HTMLButtonElement> {}
    const handleSkip = (e: HandleSkipEvent) => {
        e.preventDefault();
        console.log("Skipped to next");
    };

    const handleNewPair = useCallback(({ remoteUser }: { remoteUser: { id: string, email: string } | null }) => {
        setRemoteUser(remoteUser);
        console.log("remote user", remoteUser);
        socket?.emit("room:join", { room: generateRandomString(), email: user?.email, peerEmail: remoteUser?.email });
    }, [socket]);

    //   const handleAddUser = useCallback(({ email, socketId }: { email: string, socketId: string }) => {
    //     setSocketUser({ email, socketId });
    //     socket?.emit("find:pair", email);
    // console.log("Emitted 'find:pair' event for email:", email);
    // socket?.emit("room:join", { room: generateRandomString(), email: user?.email, peerEmail: remoteUser?.email });
    // console.log("Emitted 'room:join' event with data:", { room: generateRandomString(), email: user?.email, peerEmail: remoteUser?.email });

    //   }, [socket]);

    const handleAddUser = useCallback(({ email, socketId }: { email: string, socketId: string }) => {
        // setSocketUser({ email, socketId });
        console.log("in user added",socketId,email)
        socket?.emit("find:pair", {email});
    }, [socket]);

    const handleRoomJoin = useCallback(() => {
        handleCallUser();
    }, []);

    const handleCallUser = useCallback(async () => {
        const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
        });
        const offer = await peer.getOffer();
        socket?.emit("user:call", { to: remoteUser?.id, offer });
        setMyStream(stream);
    }, [remoteUser, socket]);

    const handleUserJoin = useCallback(({ message, participants }: { message: string, participants: string[] }) => {
        console.log(message);
        console.log(participants);
    }, []);

    const handleIncommingCall = useCallback(
        async ({ id, offer, email }: { id: string; offer: RTCSessionDescriptionInit; email: string }) => {
        setRemoteUser({ id, email });
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: true,
        });
        setMyStream(stream);
        console.log(`Incoming Call`, id, email, offer);
        const ans = await peer.getAnswer(offer);
        socket?.emit("call:accepted", { to: id, ans });
        },
        [socket]
    );

    const sendStreams = useCallback(() => {
        if (!myStream) return;
        for (const track of myStream.getTracks()) {
        const peerConnection = peer.getPeer();
        if (peerConnection) {
            peerConnection.addTrack(track, myStream);
        }
        }
    }, [myStream]);
    // const sendStreams = useCallback(() => {
    //   if (myStream) {
    //     for (const track of myStream.getTracks()) {
    //       for (const track of myStream?.getTracks()) {
    //         const peerConnection = peer.getPeer();
    //         if (peerConnection) {
    //           peerConnection.addTrack(track, myStream);
    //         }
    //       }
    //     }
    //   }
    // }, [myStream]);

    const handleCallAccepted = useCallback(
        ({ id, ans, email }: { id: string; ans: RTCSessionDescriptionInit; email: string }) => {
            peer.setLocalDescription(ans);
            console.log("Call Accepted!",id,email);
            sendStreams();
        },
        [sendStreams]
    );

    const handleNegoNeeded = useCallback(async () => {
        const offer = await peer.getOffer();
        socket?.emit("peer:negotiation:needed", { offer, to: remoteUser?.id });
    }, [remoteUser, socket]);

    useEffect(() => {
        const peerConnection = peer.getPeer();
        if (peerConnection) {
        peerConnection.addEventListener("negotiationneeded", handleNegoNeeded);
        }
        return () => {
        const peerConnection = peer.getPeer();
        if (peerConnection) {
            peerConnection.removeEventListener("negotiationneeded", handleNegoNeeded);
        }
        };
    }, [handleNegoNeeded]);

    const handleNegoNeedIncomming = useCallback(
        async ({ id, offer, email }: { id: string; offer: RTCSessionDescriptionInit; email: string }) => {
        const ans = await peer.getAnswer(offer);
        console.log(email)
        socket?.emit("peer:negotiation:done", { to: id, ans });
        },
        [socket]
    );

    const handleNegoNeedFinal = useCallback(async ({ ans }: { ans: RTCSessionDescriptionInit }) => {
        await peer.setLocalDescription(ans);
        sendStreams();
        setIsPlaying(true);
    }, []);

    useEffect(() => {
        const peerConnection = peer.getPeer();
        if (peerConnection) {
        peerConnection.addEventListener("track", async (ev: RTCTrackEvent) => {
            const remoteStream: readonly MediaStream[] = ev.streams;
            console.log("GOT TRACKS!!");
            setRemoteStream(remoteStream[0] || null);
        });
        }
    }, []);

    useEffect(() => {
        socket?.on("pair:found", handleNewPair);
        socket?.on("pair:waiting", () => setWaiting(true));
        socket?.on("user:added", handleAddUser);
        socket?.on("room:join:success", handleRoomJoin);
        socket?.on("user:joined", handleUserJoin);
        socket?.on("incomming:call", handleIncommingCall);
        socket?.on("call:accepted", handleCallAccepted);
        socket?.on("peer:negotiation:needed", handleNegoNeedIncomming);
        socket?.on("peer:negotiation:final", handleNegoNeedFinal);
        return () => {
        socket?.off("pair:found", handleNewPair);
        socket?.off("pair:waiting", () => setWaiting(true));
        socket?.off("user:added", handleAddUser);
        socket?.off("room:join:success", handleRoomJoin);
        socket?.off("user:joined", handleUserJoin);
        socket?.off("incomming:call", handleIncommingCall);
        socket?.off("call:accepted", handleCallAccepted);
        socket?.off("peer:negotiation:needed", handleNegoNeedIncomming);
        socket?.off("peer:negotiation:final", handleNegoNeedFinal);
        };
    }, [socket, handleNewPair, handleAddUser, setWaiting, handleRoomJoin, handleUserJoin]);
    return (
        <div className="h-screen bg-gradient-to-b from-black to-zinc-900">
            <div className="h-screen max-w-7xl mx-auto grid grid-cols-2 gap-4 p-4">
                {/* First column */}
                <div className="grid grid-rows-[0.83fr_0.17fr] gap-4">
                {/* Remote Video */}
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative">
                        <div className="absolute top-2 left-2 px-3 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full">
                        Remote User
                        </div>
                        <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                        {remoteStream && !waiting ? (
                            <ReactPlayer
                            playing={isPlaying}
                            url={remoteStream}
                            width="100%"
                            height="100%"
                            />
                        ) : (
                            <VideoIcon className="h-40 w-40 text-zinc-700" />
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
        
                {/* Second column */}
                <div className="grid grid-rows-[0.60fr_0.40fr] gap-4">
                {/* Your Video */}
                <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative">
                    <div className="absolute top-2 left-2 px-3 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full">
                    You
                    </div>
                    <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                    {myStream && !waiting ? (
                        <ReactPlayer
                        playing
                        muted
                        url={myStream}
                        width="100%"
                        height="100%"
                        />
                    ) : (
                        <VideoIcon className="h-40 w-40 text-zinc-700" />
                    )}
                    </div>
                </div>
        
                {/* Chat */}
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

export default Room