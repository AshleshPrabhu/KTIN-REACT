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
        if (num === 1 && remoteUser) {
            console.log("Calling user...");
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: true,
                });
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
        handleCallUser(num,remoteUser);
    }, []);

    // const handleIncommingCall = useCallback(
    //     async ({ id, offer, email }: { id: string; offer: RTCSessionDescriptionInit; email: string }) => {
    //         console.log("step 6 done incoming call", id, offer, email);
    //         setRemoteUser({ id, email });
    //         const stream = await navigator.mediaDevices.getUserMedia({
    //             audio: true,
    //             video: true,
    //         });
    //         setMyStream(stream);
    //         console.log(`Incoming Call`, id, email, offer);
    //         const ans = await peer.getAnswer(offer);
    //         socket?.emit("call:accepted", { to: id, ans });
    //     },
    //     [socket]
    // );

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
                setMyStream(mockStream);
        
                console.log(`Incoming Call`, id, email, offer);
                // const ans = await peer.getAnswer(offer);
                 // Set the remote description
                await peer.getPeer()?.setRemoteDescription(new RTCSessionDescription(offer));

                // Generate an answer SDP and set it locally
                const ans = await peer.getAnswer(offer);
                console.log("Generated answer SDP:", ans);
                console.log("ans in incomming",ans)
                socket?.emit("call:accepted", { to: id, ans });
                setIspeer(false)
            } catch (error) {
                console.error("Error handling incoming call:", error);
            }
        },
        [socket]
    );
    
    // const sendStreams = useCallback((stream?: MediaStream) => {
    //     if (!stream) return;
    //     console.log("Send streams")
    //     stream.getTracks().forEach(track => {
    //         peer.getPeer()?.addTrack(track, stream);
    //     });
    // }, []);
    const sendStreams = useCallback(
        (stream?: MediaStream) => {
            if (!stream) {
                console.log("No stream available")
                return
            };
            console.log("Send streams");
            stream.getTracks().forEach((track) => {
                peer.getPeer()?.addTrack(track, stream);
            });
        },
        [peer]
    );
    const handleCallAccepted = useCallback(
        async({ id, ans, email }: { id: string; ans: RTCSessionDescriptionInit; email: string }) => {
            console.log("step 7 done call accepted", id, ans, email);

            try {
                // Ensure the peer connection is ready to accept the local description
                if (peer.getPeer()?.signalingState !== "have-local-offer") {
                    console.warn("PeerConnection is not in 'have-local-offer' state. Cannot set local description.");
                    return;
                }

                // Set the remote answer as the local description
                await peer.getPeer()?.setRemoteDescription(new RTCSessionDescription(ans));

                console.log("Call accepted and remote description set:", id, email);

                setIspeer(false);
                sendStreams(myStream || undefined);
                getTracks()
            } catch (error) {
                console.error("Error handling call accepted:", error);
            }
        },
        [sendStreams,myStream]
    );
    
    const handleNegoNeeded = useCallback(async () => {
        console.log("step 88 done negotiation needed");
        // if(!waiting){
        const offer = await peer.getOffer();
        console.log("Offer", offer);
        socket?.emit("peer:negotiation:needed", { offer, to: remoteUser?.id });
        getTracks()
        // }
    }, [remoteUser, socket]);

    useEffect(() => {
        const peerConnection = peer.getPeer();
        console.log("p",peerConnection)
        getTracks()
        if (peerConnection && peerConnection?.localDescription) {
            console.log("step 8 done negotiation neededd");
            peerConnection.addEventListener("negotiationneeded", handleNegoNeeded);
        }
        return () => {
            const peerConnection = peer.getPeer();
            if (peerConnection && peerConnection?.localDescription) {
                peerConnection.removeEventListener("negotiationneeded", handleNegoNeeded);
            }
        };
    }, [handleNegoNeeded]);

    const handleNegoNeedIncomming = useCallback(
        async ({ id, offer, email }: { id: string; offer: RTCSessionDescriptionInit; email: string }) => {
            console.log("step 9 done negotiation incom needed");
            const ans = await peer.getAnswer(offer);
            console.log(email)
            socket?.emit("peer:negotiation:done", { to: id, ans });
        },
        [socket]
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
        sendStreams();
        setIsPlaying(true);
    }, []);
    const getTracks = useCallback(() => {
        const peerConnection = peer.getPeer();
        console.log("pp",peerConnection)
        if (peerConnection?.connectionState=="new"&&peerConnection?.
            currentLocalDescription &&peerConnection?.
            currentRemoteDescription
            
            ) {
        peerConnection.addEventListener("track", async (ev: RTCTrackEvent) => {
            const remoteStream: readonly MediaStream[] = ev.streams;
            console.log("GOT TRACKS!!",remoteStream);
            setRemoteStream(remoteStream[0] || null);
        });
        }
    },[])
    useEffect(() => {
        getTracks()
    }, [getTracks]);

    useEffect(() => {
        socket?.on("pair:found", handleNewPair);
        socket?.on("pair:waiting", handlePairWaiting);
        socket?.on("user:added", handleAddUser);
        socket?.on("room:join:success", handleRoomJoin);
        socket?.on("user:joined", handleUserJoin);
        socket?.on("incomming:call", handleIncommingCall);
        socket?.on("call:accepted", handleCallAccepted);
        socket?.on("peer:negotiation:needed", handleNegoNeedIncomming);
        socket?.on("peer:negotiation:final", handleNegoNeedFinal);
        return () => {
            socket?.off("pair:found", handleNewPair);
            socket?.off("pair:waiting", handlePairWaiting);
            socket?.off("user:added", handleAddUser);
            socket?.off("room:join:success", handleRoomJoin);
            socket?.off("user:joined", handleUserJoin);
            socket?.off("incomming:call", handleIncommingCall);
            socket?.off("call:accepted", handleCallAccepted);
            socket?.off("peer:negotiation:needed", handleNegoNeedIncomming);
            socket?.off("peer:negotiation:final", handleNegoNeedFinal);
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
                {/* Your Video and Chat */}
                <div className="grid grid-rows-[0.60fr_0.40fr] gap-4">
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
