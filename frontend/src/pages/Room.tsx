import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { useSocket } from "../../context/SocketProvider";
import peer from "../../service/peer";
import axios from "axios";
import { VideoIcon, Play, Pause, SkipForward } from "lucide-react";
import { useState, useRef, useEffect, useCallback } from "react";
import { toast } from "sonner";
// import ReactPlayer from 'react-player';
import { useLocation, useNavigate } from "react-router-dom";
// import debounce from "lodash.debounce";
declare global {
    interface Window {
        pendingIceCandidates?: RTCIceCandidateInit[];
    }
}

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
    const videoRef = useRef<HTMLVideoElement | null>(null);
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
    const handleSendMessage = useCallback((e: React.FormEvent) => {
        e.preventDefault();

        console.log("message", messages)
        if (message.trim()) {
            console.log("send",message)
            const obj: Message = { text: message, time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }), sender: 'user' }
            setMessages((prevMessages) => [
                ...prevMessages,
                obj,
            ]);
            setMessage("");
            socket?.emit("message:send", { message: obj, to: remoteUser?.id });
        }else{
            toast.error("Please enter a message");
        }
    },[message, remoteUser, socket,messages]);

    const handleRecieveMessage = useCallback(({message}:{message:Message}) => {
        console.log("recieved message", message)
        setMessages((prevMessages) => [
            ...prevMessages,
            { text: message.text, time: message.time, sender: 'remote' },
        ]);
    },[messages]);

    useEffect(() => {
        console.log("User updated:", user);
    }, [user]);
    useEffect(()=>{
        console.log("isstart",isStart)  
    },[isStart])


    interface HandleStartStopEvent extends React.MouseEvent<HTMLButtonElement> {}
    // const handleStartStop = (e: HandleStartStopEvent) => {
    //     try {
    //         console.log("aaaaaa")
    //         console.log("iss",isStart)
    //         e.preventDefault();
    //         if (!user) {
    //             console.error("User is undefined. Cannot proceed with start/stop action.");
    //             return;
    //         }
    //         if (isStart) {
    //             localStorage.removeItem("num")
    //             // localStorage.removeItem("skip")  
    //             localStorage.setItem("skip", "true"); 
    //             localStorage.setItem("stop", "true"); 
    //             setMessages([
    //                 { text: "Hey! How are you?", time: "10:30 AM", sender: 'remote' },
    //                 { text: "I'm good, thanks! Ready for the chat?", time: "10:31 AM", sender: 'user' },
    //                 { text: "Yes, let's start!", time: "10:31 AM", sender: 'remote' },
    //                 { text: "Great! I have some ideas to discuss", time: "10:32 AM", sender: 'user' },
    //             ]);
    //             setRemoteUser(null);
    //             setRemoteStream(null)
    //             setIsStart(false)
    //             setIsPlaying(false)
    //             setIspeer(true)
    //             // setIsStart(false);
    //             console.log("here",socket,user,remoteUser,localStorage.getItem("room"))
    //             peer.disconnect()
    //             // setTimeout(() => {
    //             socket?.emit("disconnect:call", {user:user.email,remote:remoteUser?.id,room:localStorage.getItem("room")});
    //             // }, 1000);
    
    //         } else {
    //             setMessages([]);
    //             localStorage.setItem("skip", "false")
    //             localStorage.setItem("stop", "false")
    //             const peerConnection = peer.getPeer()
    //             console.log("peer",peerConnection)
    //             socket?.emit("add:queue", user);
    //         }
    //     } catch (error) {
    //         toast.error("something went wrong please try again")
    //     }
    // };
    const handleStartStop = (e: HandleStartStopEvent) => {
        try {
            console.log("Start/Stop button clicked, current isStart:", isStart);
            e.preventDefault();
            
            if (!user) {
                console.error("User is undefined. Cannot proceed with start/stop action.");
                return;
            }
            
            if (isStart) {
                // STOPPING - Complete cleanup
                console.log("Stopping call for user:", user.email);
                
                // Set flags immediately to prevent race conditions
                localStorage.setItem("skip", "true");
                localStorage.setItem("stop", "true");
                
                // Clean up media streams properly
                if (myStream) {
                    myStream.getTracks().forEach(track => {
                        console.log(`Stopping ${track.kind} track`);
                        track.stop();
                    });
                    setMyStream(null);
                }
                
                if (remoteStream) {
                    remoteStream.getTracks().forEach(track => {
                        track.stop();
                    });
                    setRemoteStream(null);
                }
                
                // Clean up video elements
                if (videoRef.current) {
                    videoRef.current.srcObject = null;
                    videoRef.current.load(); // Force video element to reset
                }
                
                // Disconnect peer connection
                peer.disconnect();
                
                // Get current room and remote user before clearing
                const room = localStorage.getItem("room");
                const currentRemoteUser = remoteUser;
                
                // Reset all UI states
                setIsStart(false);
                setIsPlaying(false);
                setIspeer(true);
                setRemoteUser(null);
                setMessages([
                    { text: "Hey! How are you?", time: "10:30 AM", sender: 'remote' },
                    { text: "I'm good, thanks! Ready for the chat?", time: "10:31 AM", sender: 'user' },
                    { text: "Yes, let's start!", time: "10:31 AM", sender: 'remote' },
                    { text: "Great! I have some ideas to discuss", time: "10:32 AM", sender: 'user' },
                ]);
                
                // Clean up localStorage
                localStorage.removeItem("num");
                localStorage.removeItem("room");
                
                // Notify backend about disconnect
                socket?.emit("disconnect:call", {
                    user: user.email,
                    remote: currentRemoteUser?.id,
                    room: room,
                    isStop: true
                });
                
                // Reset flags after a short delay to allow for proper cleanup
                setTimeout(() => {
                    localStorage.setItem("skip", "false");
                    localStorage.setItem("stop", "false");
                    console.log("Stop cleanup completed, ready for next start");
                }, 500);
                
            } else {
                // STARTING - Fresh initialization
                console.log("Starting call for user:", user.email);
                
                // Ensure clean state before starting
                localStorage.setItem("skip", "false");
                localStorage.setItem("stop", "false");
                localStorage.removeItem("num");
                localStorage.removeItem("room");
                
                // Clear any existing messages for fresh session
                setMessages([]);
                
                // Ensure peer connection is properly initialized
                const peerConnection = peer.getPeer();
                if (!peerConnection) {
                    console.log("Initializing new peer connection for start");
                    peer.init();
                }
                
                // Add to queue
                console.log("Adding user to queue:", user);
                socket?.emit("add:queue", user);
            }
        } catch (error) {
            console.error("Error in handleStartStop:", error);
            toast.error("Something went wrong, please try again");
            
            // Reset to safe state on error
            localStorage.setItem("skip", "false");
            localStorage.setItem("stop", "false");
            setIsStart(false);
            setIsPlaying(false);
            setIspeer(true);
        }
    };
    interface HandleSkipEvent extends React.MouseEvent<HTMLButtonElement> {}

    
    // const handleSkip = useCallback((e: HandleSkipEvent) => {
    //     console.log("skip request",user)
    //     e.preventDefault(); 
    //     console.log("Skipped to next");
    //     const room = localStorage.getItem("room")
    //     socket?.emit("skip",{to:remoteUser?.id,room})
    // },[remoteUser])
    const handleSkip = useCallback((e: HandleSkipEvent) => {
        console.log("Skip button clicked", user);
        e.preventDefault();
        
        const currentSkipStatus = localStorage.getItem("skip");
        console.log("Current skip status:", currentSkipStatus);
        
        // Only proceed if not already skipping
        if (currentSkipStatus !== "true") {
            console.log("Sending skip request...");
            const room = localStorage.getItem("room");
            socket?.emit("skip", { to: remoteUser?.id, room });
        } else {
            console.log("Skip already in progress, ignoring...");
        }
    }, [remoteUser, socket, user]);
    
    // const handleSkipFn=({nflag=false,room}:{nflag:boolean,room:string})=>{
    //     localStorage.removeItem("num")
    //     const skip = localStorage.getItem("skip")
    //     if(skip==="false"){
    //         console.log("skip fn")
    //         socket?.emit("leave:room",{room})
    //         localStorage.removeItem("room")
    //         localStorage.setItem("skip","true")
    //         setMyStream(null)
    //         setRemoteStream(null)
    //         setRemoteUser(null)
    //         setIsStart(false)   
    //         setIsPlaying(false)
    //         setIspeer(true)
    //         if (videoRef.current) {
    //             videoRef.current.srcObject = null;
    //         }
    //         setMessages([
    //             { text: "Hey! How are you?", time: "10:30 AM", sender: 'remote' },
    //             { text: "I'm good, thanks! Ready for the chat?", time: "10:31 AM", sender: 'user' },
    //             { text: "Yes, let's start!", time: "10:31 AM", sender: 'remote' },
    //             { text: "Great! I have some ideas to discuss", time: "10:32 AM", sender: 'user' },
    //         ]);
    //         console.log("peer1",peer.getPeer())
    //         peer.disconnect()
    //         console.log("peer2", peer.getPeer())
    //         peer.init()
    //         console.log("peer",peer.getPeer())

    //         // setTimeout(() => {
    //         //     // socket?.emit("find:pair",{email:user?.email,nflag})
    //         socket?.emit("add:queue",{...user,nflag:true})

    //         // }, 1000);
    //     }
    // }
    const handleSkipFn = ({ nflag = false, room }: { nflag: boolean, room: string }) => {
        localStorage.removeItem("num");
        const skip = localStorage.getItem("skip");
        
        console.log("Skip function called, current skip flag:", skip);
        
        if (skip === "false" || skip === null) { // Also handle null case
            console.log("Processing skip...");
            
            // Set skip to true immediately to prevent duplicate calls
            localStorage.setItem("skip", "true");
            
            // Clean up the current connection
            if (videoRef.current) {
                videoRef.current.srcObject = null;
            }
            
            // Stop media tracks before disconnecting
            if (myStream) {
                myStream.getTracks().forEach(track => {
                    track.stop();
                });
            }
            if (remoteStream) {
                remoteStream.getTracks().forEach(track => {
                    track.stop();
                });
            }
            
            // Disconnect peer connection
            peer.disconnect();
            
            // Leave room
            socket?.emit("leave:room", { room });
            localStorage.removeItem("room");
            
            // Reset all states
            setMyStream(null);
            setRemoteStream(null);
            setRemoteUser(null);
            setIsStart(false);
            setIsPlaying(false);
            setIspeer(true);
            
            // Reset messages
            setMessages([
                { text: "Hey! How are you?", time: "10:30 AM", sender: 'remote' },
                { text: "I'm good, thanks! Ready for the chat?", time: "10:31 AM", sender: 'user' },
                { text: "Yes, let's start!", time: "10:31 AM", sender: 'remote' },
                { text: "Great! I have some ideas to discuss", time: "10:32 AM", sender: 'user' },
            ]);
            
            // Reinitialize peer connection and find new pair
            setTimeout(() => {
                peer.init();
                console.log("Peer reinitialized:", peer.getPeer());
                
                // Reset skip flag and find new pair
                localStorage.setItem("skip", "false");
                socket?.emit("add:queue", { ...user, nflag: true });
            }, 1000); // Give some time for cleanup to complete
        } else {
            console.log("Skip already processed, ignoring duplicate call");
        }
    };


    const handleNewPair = useCallback(({ id, email, room, num,nflag=false }: { id: string, email: string, room: string, num: number,nflag:boolean }) => {
        console.log("step 3 done new pair with remote user", id, email, room, num);
        let existingNum = localStorage.getItem("num");
        if (!existingNum) {
            localStorage.setItem("num", num.toString());
        }
        const newRemoteUser = { id, email };
        setRemoteUser(newRemoteUser);
        socket?.emit("room:join", { room, remoteUser:newRemoteUser, email: user?.email, peerEmail: email, num: existingNum ? parseInt(existingNum) : num ,nflag});
    }, [socket, user]);
    
    const handleAddUser = useCallback(({ email, socketId,nflag }: { email: string, socketId: string,nflag:boolean }) => {
        // setSocketUser({ email, socketId });
        console.log("step 2 done adding user",email,socketId)
        socket?.emit("find:pair", {email,nflag});
    }, [socket]);

    const handleRoomJoin = useCallback(() => {
        console.log("step 4 done room join")
    }, []);
    
    const handleCallUser = useCallback(async (num: number, remoteUser: { id: string; email: string } | null ,nflag:boolean=false) => {
        console.log("step 5 done call user", num, remoteUser);
        if (num === 1 && remoteUser) {
            console.log("Calling user...");
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: true,
                });
                console.log("Stream:", stream);
                const peerConnection = peer.getPeer();
                if (!peerConnection) {
                    console.warn("PeerConnection is not available.");
                    return;
                }
                // console.log("m ",stream)
                peerConnection.ontrack = (event) => {
                    console.log("Caller received remote track:", event);
                    const [incomingStream] = event.streams;
                    if (incomingStream) {
                        console.log("Setting remote stream for caller:", incomingStream);
                        setRemoteStream(incomingStream);
                        setIsStart(true);
                        setIsPlaying(true);
                        
                        // Update video element
                        if (videoRef.current) {
                            videoRef.current.srcObject = incomingStream;
                            videoRef.current.play().catch(err => 
                                console.error("Error playing remote video:", err)
                            );
                        }
                    }
                };
                stream.getTracks().forEach((track) => {
                    // console.log("tracks from call user")
                    console.log(track)
                    peerConnection?.addTrack(track,stream);
                });


                    // console.log("Remote User:", remoteUser);
                    // console.log("PeerConnection:", peerConnection);

                // 📌 Emit ICE candidates to signaling server
                peerConnection.addEventListener("icecandidate", (event) => {
                    if (event.candidate) {
                        // console.log("Sending ICE candidate from caller:", event.candidate);
                        socket?.emit("ice-candidate", {
                            candidate: event.candidate,
                            to: remoteUser.id, // Send it to the correct remote user
                        });
                    } else {
                        console.log("No ICE candidate generated.");
                    }
                });

                // Create offer, set local description, and send to receiver
                const offer = await peer.getOffer();
                setMyStream(stream);
                setMessages([])
                socket?.emit("user:call", { to: remoteUser.id, offer,nflag });
                setIspeer(false);
            }   catch (error) {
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
                    // sendStreams();
                    const peerConnection = peer.getPeer()
                    mockStream.getTracks().forEach((track) => {
                        peerConnection?.addTrack(track);
                    });
                    socket?.emit("user:call", { to: remoteUser.id, offer,nflag });
                    setIspeer(false);
                    setMyStream(mockStream);

                    console.log("Your camera or microphone is already in use by another application.");
                } else {
                    alert("Failed to access your camera or microphone. Please check permissions.");
                }
            }
        }
    }, [socket,remoteUser]);
    const handleUserJoin = useCallback(({ message, participants, num, remoteUser, nflag=false,room} : { message: string, participants: string[],num:number,remoteUser:{id:string,email:string},nflag:boolean,room:string }) => {
        try {
            console.log("step 5 done user join", message, participants,num);
            console.log("num",num)  
            localStorage.setItem("room",room)
            handleCallUser(num,remoteUser,nflag);
        } catch (error) {
            socket?.emit("error:call")
        }
    }, [handleCallUser]);
    const remote = useCallback(()=>{
        const peerConnection = peer.getPeer();
        if (peerConnection) {
            peerConnection.ontrack = (event) => {
                console.log("Receiving remote stream:", event.streams[0]);
                setRemoteStream(event.streams[0]); // Save remote stream for UI
            };
        }
    },[peer])
    // useEffect(() => {
    //     const peerConnection = peer.getPeer();
    
    //     if (peerConnection) {
    //         peerConnection.ontrack = (event) => {
    //             console.log("Receiving remote stream:", event.streams[0]);
    //             setRemoteStream(event.streams[0]); // Save remote stream for UI
    //         };
    //     }
    // }, [peer]);
    
    // const handleIncommingCall = useCallback(
    //     async ({ id, offer, email,nflag=false }: { id: string; offer: RTCSessionDescriptionInit; email: string,nflag:boolean }) => {
    //         console.log("step 6 done incoming call", id, offer, email);
    //         // setRemoteUser({ id, email });
    //         try {
    //             // if(nflag){
    //             //     peer.init()
    //             // }
    //             // if (peer?.getPeer()?.signalingState !== "stable") {
    //             //     console.warn("PeerConnection is not stable. Cannot set remote description.");
    //             //     return;
    //             // }
    
    //             // Create a mock MediaStream for testing
    //             // const createMockStream = () => {
    //             //     const canvas = document.createElement("canvas");
    //             //     canvas.width = 640;
    //             //     canvas.height = 480;
                
    //             //     const ctx = canvas.getContext("2d");
    //             //     if (ctx) {
    //             //         ctx.fillStyle = "green";
    //             //         ctx.fillRect(0, 0, canvas.width, canvas.height);
    //             //         ctx.fillStyle = "white";
    //             //         ctx.font = "30px Arial";
    //             //         ctx.fillText("Mock Stream", 50, 50);
    //             //     }
                
    //             //     // Create video track
    //             //     const videoTrack = canvas.captureStream().getVideoTracks()[0];
                
    //             //     // Create audio context
    //             //     const audioContext = new AudioContext();
    //             //     const gainNode = audioContext.createGain();
    //             //     gainNode.gain.setValueAtTime(0.2, audioContext.currentTime); // Lower volume
                
    //             //     const dst = audioContext.createMediaStreamDestination();
    //             //     gainNode.connect(dst);
                
    //             //     // Function to play a short beep every 5 seconds
    //             //     const playBeep = () => {
    //             //         const oscillator = audioContext.createOscillator();
    //             //         oscillator.type = "sine"; // Smooth beep
    //             //         oscillator.frequency.setValueAtTime(220, audioContext.currentTime); // Lower frequency beep
    //             //         oscillator.connect(gainNode);
    //             //         oscillator.start();
    //             //         setTimeout(() => {
    //             //             oscillator.stop();
    //             //         }, 500); // Beep lasts for 500ms
    //             //     };
                
    //             //     // Play beep every 5 seconds
    //             //     setInterval(playBeep, 5000);
                
    //             //     // Start with an initial beep
    //             //     playBeep();
                
    //             //     const audioTrack = dst.stream.getAudioTracks()[0];
                
    //             //     return new MediaStream([videoTrack, audioTrack]);
    //             // };
    //             const mockStream = await navigator.mediaDevices.getUserMedia({
    //                 audio: true,
    //                 video: true,
    //             });
                
    //             console.log(`Incoming Call`, id, email, offer);
    //             const peerConnection = peer.getPeer();
    //             if(!peerConnection){
    //                 return;
    //             }
    //             peerConnection.ontrack = (event) => {
    //                 console.log("Callee received remote track:", event);
    //                 const [incomingStream] = event.streams;
    //                 if (incomingStream) {
    //                     console.log("Setting remote stream for callee:", incomingStream);
    //                     setRemoteStream(incomingStream);
                        
    //                     if (videoRef.current) {
    //                         videoRef.current.srcObject = incomingStream;
    //                         videoRef.current.play().catch(err => 
    //                             console.error("Error playing remote video:", err)
    //                         );
    //                     }
    //                 }
    //             };
    //             mockStream.getTracks().forEach((track) => {
    //                 console.log("tracks from incomming call",track)
    //                 console.log("pe",peerConnection)
    //                 peerConnection?.addTrack(track,mockStream);
    //             });
    //             const ans = await peer.getAnswer(offer);
    //             peerConnection?.addEventListener("icecandidate", (event) => {
    //                 if (event.candidate) {
    //                     // console.log("Sending ICE candidate from callee:", event.candidate);
    //                     socket?.emit("ice-candidate", {
    //                         candidate: event.candidate,
    //                         to: remoteUser?.id, // Sending ICE candidate to the caller
    //                     });
    //                 }
    //             });
    //             // const mockStream = createMockStream();
    //             setMyStream(mockStream);
    //             setIsStart(true)
    //             setIsPlaying(true)
    //             setMessages([])
    //             peerConnection?.addEventListener("icecandidate", (event) => {
    //                 if (event.candidate) {
    //                     // console.log("Sending ICE candidate:", event.candidate);
    //                     socket?.emit("ice-candidate", { candidate: event.candidate, to: remoteUser?.id });
    //                 }else{
    //                     console.log("No ICE candidate found");  
    //                     console.log(event)
    //                 }
    //             });
                
    
    //             // sendStreams();
                
    //             // getTracks();
    //             // console.log("peer connection",peerConnection)
    //             // if (peerConnection) {
    //             //     peerConnection.ontrack = (event) => {
    //             //         console.log("incomming track",event)
    //             //         if (videoRef.current) {
    //             //             videoRef.current.srcObject = new MediaStream([event.track]);
    //             //             videoRef.current.play();
    //             //         }
    //             //     };
    //             // }
    //             socket?.emit("call:accepted", { to: id, ans,nflag });
    //             setIspeer(false);
    //         } catch (error) {
    //             console.error("Error handling incoming call:", error);
    //         }
    //     },
    //     [socket,remoteUser]
    // );
    const handleIncommingCall = useCallback(
    async ({ id, offer, email, nflag = false }: { id: string; offer: RTCSessionDescriptionInit; email: string, nflag: boolean }) => {
        console.log("step 6 done incoming call", id, offer, email);
        setRemoteUser({ id, email });
        try {
            const mockStream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: true,
            });
            
            const peerConnection = peer.getPeer();
            if (!peerConnection) {
                return;
            }

            // Set up track handler BEFORE creating answer
            peerConnection.ontrack = (event) => {
                console.log("Callee received remote track:", event);
                const [incomingStream] = event.streams;
                if (incomingStream) {
                    console.log("Setting remote stream for callee:", incomingStream);
                    setRemoteStream(incomingStream);
                    
                    if (videoRef.current) {
                        videoRef.current.srcObject = incomingStream;
                        videoRef.current.play().catch(err => 
                            console.error("Error playing remote video:", err)
                        );
                    }
                }
            };

            // Add local tracks BEFORE creating answer
            mockStream.getTracks().forEach((track) => {
                console.log("Adding track from callee:", track);
                peerConnection.addTrack(track, mockStream);
            });

            // Create answer
            const ans = await peer.getAnswer(offer);
            if (!ans) {
                throw new Error("Failed to create answer");
            }

            // Process any pending ICE candidates after setting remote description
            processPendingIceCandidates();

            // Set up ICE candidate handling
            peerConnection.addEventListener("icecandidate", (event) => {
                if (event.candidate) {
                    socket?.emit("ice-candidate", {
                        candidate: event.candidate,
                        to: id,
                    });
                }
            });

            setMyStream(mockStream);
            setIsStart(true);
            socket?.emit("call:accepted", { to: id, ans, nflag });
            setIspeer(false);
        } catch (error) {
            console.error("Error handling incoming call:", error);
        }
    },
    [socket, remoteUser]
);

    // const sendStreams = useCallback(() => {
    //     if (!myStream) {
    //         console.warn("myStream is null. Cannot send tracks.");
    //         return;
    //     }
    //     console.log("Local stream tracks:", myStream?.getTracks());
    //     const peerConnection = peer.getPeer();
    //     if (!peerConnection) {
    //         console.warn("PeerConnection is not available.");
    //         return;
    //     }
    
    //     const senders = peerConnection.getSenders();
    
    //     myStream.getTracks().forEach(track => {
    //         // Check if the track is already added
    //         const trackAlreadyAdded = senders.some(sender => sender.track === track);
    //         if (!trackAlreadyAdded) {
    //             console.log(`Adding ${track.kind} track...`);
    //             peerConnection.addTrack(track, myStream);
    //         } else {
    //             console.warn(`Track already added: ${track.kind}`);
    //         }
    //     });
    
    //     console.log("All tracks sent:", myStream.getTracks());
    // }, [myStream]);
    // useEffect(()=>{
    //     const peerConnection = peer.getPeer();
    //     if (peerConnection) {
    //         peerConnection.ontrack = (event) => {
    //             console.log("use effect track",event)
    //             if (videoRef.current) {
    //                 videoRef.current.srcObject = new MediaStream([event.track]);
    //                 videoRef.current.play();
    //             }
    //         };
    //     }
    // },[peer])
    
    const sendStreams = useCallback(() => {
        if (!myStream) {
            console.warn("myStream is null. Cannot send tracks.");
            return;
        }
        console.log("Local stream tracks:", myStream?.getTracks());
    
        const peerConnection = peer.getPeer();
        if (!peerConnection) {
            console.warn("PeerConnection is not available.");
            return;
        }
    
        myStream.getTracks().forEach(track => {
            const sender = peerConnection.getSenders().find(s => s.track?.kind === track.kind);
            
            if (sender) {
                console.log(`Replacing ${track.kind} track...`);
                sender.replaceTrack(track);
            } else {
                console.log(`Adding ${track.kind} track...`);
                peerConnection.addTrack(track, myStream);
            }
        });
    
        console.log("All tracks sent:", myStream.getTracks());
    }, [myStream]);

    // const remoteVideoRef = useRef<HTMLVideoElement>(null);
    // useEffect(() => {
    //     console.log("Remote stream changed:", remoteStream);
    //     console.log("remote video ref",remoteVideoRef.current)
    //     if (remoteStream && remoteVideoRef.current) {
    //         console.log("Attaching remote stream to video element...");
    //         remoteVideoRef.current.srcObject = remoteStream;
    //     }
    // }, [remoteStream]);
    
    // const handleCallAccepted = useCallback(
    //     async ({ id, ans, email,nflag }: { id: string; ans: RTCSessionDescriptionInit; email: string ; nflag:boolean }) => {
    //         console.log("Step 7: Call accepted", id, ans, email);
    
    //         try {
    //             const signalingState = peer.getPeer()?.signalingState;
    //             console.log("Current signaling state:", signalingState);
    
    //             // if (signalingState !== "have-local-offer") {
    //             //     console.warn(
    //             //         "Cannot set local description. Expected signaling state 'have-local-offer', got:",
    //             //         signalingState
    //             //     );
    //             //     return;
    //             // }
    
    //             // Set the remote description
    //             await peer.setLocalDescription(new RTCSessionDescription(ans));
    
    //             console.log("Call accepted and remote description set successfully:", id, email);
    //             console.log("Local Description:", peer.getPeer()?.localDescription);
    //             console.log("Remote Description:", peer.getPeer()?.remoteDescription);
    //             setIsStart(true)
    //             // negoFn()
    //             setIspeer(false);

    //             // if(nflag) handleNegoNeeded()
    //             // getTracks();
    //             // const peerConnection = peer.getPeer();
    //             // console.log("peer connection",peerConnection)
    //             // if (peerConnection) {
    //             //     peerConnection.ontrack = (event) => {
    //             //         console.log("call accepted track",event)
    //             //         if (videoRef.current) {
    //             //             videoRef.current.srcObject = new MediaStream([event.track]);
    //             //             videoRef.current.play();
    //             //         }
    //             //     };
    //             // }
    //         } catch (error) {
    //             console.error("Error handling call accepted:", error);
    //             socket?.emit("error:call");
    //         }
    //     },
    //     [ myStream]
    // );
    const handleCallAccepted = useCallback(
    async ({ id, ans, email, nflag }: { id: string; ans: RTCSessionDescriptionInit; email: string; nflag: boolean }) => {
        console.log("Step 7: Call accepted", id, ans, email);

        try {
            const peerConnection = peer.getPeer();
            if (!peerConnection) {
                console.error("PeerConnection not available");
                return;
            }

            const signalingState = peerConnection.signalingState;
            console.log("Current signaling state:", signalingState);

            if (signalingState === "have-local-offer") {
                // Set the remote description (answer from callee)
                await peer.setLocalDescription(ans);
                console.log("Call accepted and remote description set successfully");
                setIsStart(true);
                setIspeer(false);
            } else {
                console.warn(`Cannot accept call. Current signaling state: ${signalingState}, expected: have-local-offer`);
                // Try to recover by creating a new offer
                if (signalingState === "stable") {
                    console.log("Connection is stable, creating new offer...");
                    const offer = await peer.getOffer();
                    if (offer && remoteUser) {
                        socket?.emit("user:call", { to: remoteUser.id, offer, nflag: true });
                    }
                }
            }
        } catch (error) {
            console.error("Error handling call accepted:", error);
            socket?.emit("error:call");
        }
    },
    [myStream, remoteUser, socket]
);
    
    const isNegotiatingRef = useRef(false); // Prevent duplicate negotiations

    const handleNegoNeeded = useCallback(async () => {
        if (isNegotiatingRef.current) {
            console.log("Negotiation already in progress, skipping...");
            return;
        }
        isNegotiatingRef.current = true;
        console.log("step 88 done negotiation needed");
        const peerConnection = peer.getPeer();
        if (!peerConnection || !peerConnection.localDescription) {
            console.log("peerConnection or localDescription not ready yet");
            isNegotiatingRef.current = false;
            return;
        }

        try {
            const offer = await peer.getOffer();
            console.log("Offer", offer);
            if (offer) {
                socket?.emit("peer:negotiation:needed", { offer, to: remoteUser?.id });
            } else {
                console.error("Offer is undefined");
            }
        } catch (error) {
            console.error("Error creating offer:", error);
        } finally {
            isNegotiatingRef.current = false;
        }
    }, [remoteUser, socket]);

    const negoFn = useCallback(() => {
        const peerConnection = peer.getPeer();

        if (!peerConnection) return;
        
        const onNegotiationNeeded = () => {
            console.log("negotiationneeded event fired");
            handleNegoNeeded();
        };
        
        peerConnection.addEventListener("negotiationneeded", onNegotiationNeeded);
        
        return () => {
            console.log("Removing negotiationneeded listener");
            peerConnection.removeEventListener("negotiationneeded", onNegotiationNeeded);
        };
    }, [handleNegoNeeded]);

    // useEffect(() => {
    //     const cleanup = negoFn();
    //     return cleanup;
    // }, [negoFn]);
    
    const handleNegoNeedIncomming = useCallback(
        async ({ id, offer, email }: { id: string; offer: RTCSessionDescriptionInit; email: string }) => {
            console.log("step 9 done negotiation incom needed",offer);
            const ans = await peer.getAnswer(offer)
            console.log(email)
            console.log("my stream",myStream)
            sendStreams()
            remote()
            getTracks()
            socket?.emit("peer:negotiation:done", { to: id, ans });
        },
        [socket,myStream]
    );

    const handlePairWaiting = useCallback(({email}:{email:string}) => {
        if(ispeer){
            console.log("pair waiting",ispeer);
            setTimeout(() => {
                if(ispeer) socket?.emit("find:pair", {email});
            }, 3000);
        }
    },[ispeer])

    const handleNegoNeedFinal = useCallback(async ({ ans }: { ans: RTCSessionDescriptionInit }) => {
        console.log("step 10 done negotiation final");
        await peer.setLocalDescription(ans);
        sendStreams();
        remote()
        getTracks()
        socket?.emit("peer:negotiation:final:done", { to: remoteUser?.id });
        setIsPlaying(true);
    }, [ sendStreams, remoteUser]);

    
    const getTracks = useCallback(() => {
        console.log("get tracks")
        const peerConnection = peer.getPeer();
        if (!peerConnection) {
            console.warn("PeerConnection not available.");
            return;
        }
        
        console.log("PeerConnection found:", peerConnection);
        
        peerConnection.ontrack = (ev: RTCTrackEvent) => {
            const [remoteStream] = ev.streams;
            console.log("Received remote stream:", remoteStream);
            
            if (remoteStream) {
                setIsStart(true)
                remoteStream.getTracks().forEach(track => {
                    console.log(`Remote Track received: ${track.kind}, enabled: ${track.enabled}`);
                    if (track.kind === "video") {
                        track.enabled = true;
                    }
                });

                // Update the video reference with the remote stream
                if (videoRef.current) {
                    videoRef.current.srcObject = remoteStream;
                    videoRef.current.play().catch(err => 
                        console.error("Error playing remote video:", err)
                    );
                }

                setRemoteStream(prevStream => {
                    if (prevStream !== remoteStream) {
                        console.log("Updating remote stream...");
                        return remoteStream;
                    }
                    return prevStream;
                });
            }
        };
    }, [peer]);
    

    // useEffect(() => {
    //     if (!myStream) {
    //         console.warn("myStream is null. Cannot send tracks.");
    //         return;
    //     }
    
    //     const peerConnection = peer.getPeer();
    //     if (!peerConnection) {
    //         console.warn("PeerConnection is not available.");
    //         return;
    //     }
    
    //     const senders = peerConnection.getSenders();
    
    //     // Remove tracks that are no longer in the stream
    //     senders.forEach((sender) => {
    //         if (sender.track && !myStream.getTracks().includes(sender.track)) {
    //             peerConnection.removeTrack(sender);
    //         }
    //     });
    
    //     // Add new tracks if they are not already added
    //     for (const track of myStream.getTracks()) {
    //         const trackAlreadyAdded = senders.some((sender) => sender.track === track);
    //         if (!trackAlreadyAdded) {
    //             peerConnection.addTrack(track, myStream);
    //         }
    //     }
    // }, [myStream, peer]);
    
    
    // useEffect(() => {
    //     console.log("Remote Stream:", remoteStream);
    //     const peerConnection = peer.getPeer();
    //     peerConnection?.addEventListener("track", (ev) => {
    //         const [incomingStream] = ev.streams;
    //         console.log("Track event fired. Incoming stream:", incomingStream);
    //     });
        
    //     if (remoteStream) {
    //         remoteStream.getTracks().forEach((track) =>
    //             console.log(`Track kind: ${track.kind}, enabled: ${track.enabled}`)
    //         );
    //     }
    // }, [remoteStream,peer]);
    
    // useEffect(() => {
    //     getTracks()
    // }, [getTracks]);

    // useEffect(() => {
    //     if (myStream) {
    //         console.log("My Stream Details:");
    //         console.log("ID:", myStream.id);
    //         console.log("Active:", myStream.active);
    //         console.log("Tracks:");
    //         myStream.getTracks().forEach((track) => {
    //             console.log(`Track Kind: ${track.kind}`);
    //             console.log(`Track ID: ${track.id}`);
    //             console.log(`Track Enabled: ${track.enabled}`);
    //             console.log(`Track Muted: ${track.muted}`);
    //             console.log(`Track ReadyState: ${track.readyState}`);
    //             console.log(`Settings:`, track.getSettings());
    //             console.log(`Capabilities:`, track.getCapabilities());
    //         });
    //     } else {
    //         console.log("No My Stream available.");
    //     }
    // }, [myStream]);
    
    // useEffect(() => {
    //     if (remoteStream) {
    //         console.log("Remote Stream Details:");
    //         console.log("ID:", remoteStream.id);
    //         console.log("Active:", remoteStream.active);
    //         console.log("Tracks:");
    //         remoteStream.getTracks().forEach((track) => {
    //             console.log(`Track Kind: ${track.kind}`);
    //             console.log(`Track ID: ${track.id}`);
    //             console.log(`Track Enabled: ${track.enabled}`);
    //             console.log(`Track Muted: ${track.muted}`);
    //             console.log(`Track ReadyState: ${track.readyState}`);
    //             console.log(`Settings:`, track.getSettings());
    //             console.log(`Capabilities:`, track.getCapabilities());
    //         });
    //     } else {
    //         console.log("No Remote Stream available.");
    //     }
    // }, [remoteStream]);
    

    const handleNegoFinalDone = useCallback(() => {
        console.log("step 12 done negotiation final done");
        getTracks()
        setIsPlaying(true);
    }, [getTracks]);
    // const handleIceCandidate = useCallback(({ candidate }: { candidate: RTCIceCandidateInit }) => {
    //     // console.log("Received ICE candidate:", cand  idate);
        
    //     const peerConnection = peer.getPeer();
    //     if (!peerConnection) {
    //         console.warn("PeerConnection is not available.");
    //         return;
    //     }
    
    //     // 📌 Ensure remote description is set before adding candidates
    //     if (peerConnection.remoteDescription) {
    //         peerConnection.addIceCandidate(new RTCIceCandidate(candidate))
    //             .then(() => console.log("ICE candidate added successfully."))
    //             .catch((err) => console.error("Error adding ICE candidate:", err));
    //     } else {
    //         console.warn("Remote description not set yet. Delaying ICE candidate.");
    //     }
    // }, [socket]);
    const handleIceCandidate = useCallback(({ candidate }: { candidate: RTCIceCandidateInit }) => {
    const peerConnection = peer.getPeer();
    if (!peerConnection) {
        console.warn("PeerConnection is not available.");
        return;
    }

    // Check if remote description is set before adding candidates
    if (peerConnection.remoteDescription) {
        peerConnection.addIceCandidate(new RTCIceCandidate(candidate))
            .then(() => console.log("ICE candidate added successfully."))
            .catch((err) => console.error("Error adding ICE candidate:", err));
    } else {
        // Store candidate for later use
        console.warn("Remote description not set yet. Storing ICE candidate for later.");
        
        // You can store candidates in a queue and add them after remote description is set
        if (!window.pendingIceCandidates) {
            window.pendingIceCandidates = [];
        }
        window.pendingIceCandidates.push(candidate);
    }
}, []);

// Add a function to process pending ICE candidates
const processPendingIceCandidates = useCallback(() => {
    const peerConnection = peer.getPeer();
    if (peerConnection && peerConnection.remoteDescription && window.pendingIceCandidates) {
        console.log("Processing pending ICE candidates...");
        window.pendingIceCandidates.forEach((candidate: RTCIceCandidateInit) => {
            peerConnection.addIceCandidate(new RTCIceCandidate(candidate))
                .then(() => console.log("Pending ICE candidate added successfully."))
                .catch((err) => console.error("Error adding pending ICE candidate:", err));
        });
        window.pendingIceCandidates = [];
    }
}, []);

    const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        setMessage(e.target.value);
    },[]);

    const handleError = useCallback(()=>{
        peer.disconnect()
        localStorage.removeItem("num")
        setMyStream(null)
        setRemoteStream(null)
        setRemoteUser(null)
        setIsStart(false)   
        setIsPlaying(false)
        setIspeer(true)
        setMessages([
            { text: "Hey! How are you?", time: "10:30 AM", sender: 'remote' },
            { text: "I'm good, thanks! Ready for the chat?", time: "10:31 AM", sender: 'user' },
            { text: "Yes, let's start!", time: "10:31 AM", sender: 'remote' },
            { text: "Great! I have some ideas to discuss", time: "10:32 AM", sender: 'user' },
        ]);
        socket?.emit("find:pair", {email: user?.email})
    },[socket,user])


    // const handleDisconnect = ()=>{
    //     const stop = localStorage.getItem("stop")
    //     console.log("stop",stop)
    //     if(stop === "false"){
    //         localStorage.setItem("stop","true")
    //         peer.disconnect()
    //         toast.success("Stopped the call")
    //         console.log("disconnect fn")
    //         if (videoRef.current) {
    //             videoRef.current.srcObject = null;
    //         }
    //         const room = localStorage.getItem("room")
    //         socket?.emit("leave:room",{room})
    //         localStorage.removeItem("num")
    //         localStorage.removeItem("room")
    //         setMyStream(null)
    //         setRemoteStream(null)
    //         setRemoteUser(null)
    //         setIsStart(false)   
    //         setIsPlaying(false)
    //         setIspeer(true)
    //         setMessages([
    //             { text: "Hey! How are you?", time: "10:30 AM", sender: 'remote' },
    //             { text: "I'm good, thanks! Ready for the chat?", time: "10:31 AM", sender: 'user' },
    //             { text: "Yes, let's start!", time: "10:31 AM", sender: 'remote' },
    //             { text: "Great! I have some ideas to discuss", time: "10:32 AM", sender: 'user' },
    //         ]);
    //     }
    // }
    const handleDisconnect = useCallback(() => {
        const stop = localStorage.getItem("stop");
        console.log("Disconnect handler called, stop flag:", stop);
        
        // Only process if this is a legitimate disconnect (not from our own stop action)
        if (stop === "false" || stop === null) {
            console.log("Processing disconnect from remote user");
            
            // Set stop flag to prevent duplicate processing
            localStorage.setItem("stop", "true");
            
            // Clean up media streams
            if (myStream) {
                myStream.getTracks().forEach(track => {
                    track.stop();
                });
                setMyStream(null);
            }
            
            if (remoteStream) {
                remoteStream.getTracks().forEach(track => {
                    track.stop();
                });
                setRemoteStream(null);
            }
            
            // Clean up video elements
            if (videoRef.current) {
                videoRef.current.srcObject = null;
                videoRef.current.load();
            }
            
            // Disconnect peer connection
            peer.disconnect();
            
            // Clean up room
            const room = localStorage.getItem("room");
            if (room) {
                socket?.emit("leave:room", { room });
            }
            localStorage.removeItem("num");
            localStorage.removeItem("room");
            
            // Reset all states
            setRemoteUser(null);
            setIsStart(false);
            setIsPlaying(false);
            setIspeer(true);
            setMessages([
                { text: "Hey! How are you?", time: "10:30 AM", sender: 'remote' },
                { text: "I'm good, thanks! Ready for the chat?", time: "10:31 AM", sender: 'user' },
                { text: "Yes, let's start!", time: "10:31 AM", sender: 'remote' },
                { text: "Great! I have some ideas to discuss", time: "10:32 AM", sender: 'user' },
            ]);
            
            // Reset flags after cleanup
            setTimeout(() => {
                localStorage.setItem("skip", "false");
                localStorage.setItem("stop", "false");
            }, 500);
            
            toast.info("Other user disconnected");
        } else {
            console.log("Ignoring disconnect - this was from our own stop action");
        }
    }, [socket, myStream, remoteStream, videoRef]);
    
    useEffect(()=>{
        console.log("videoRef")
        console.log(videoRef)
    },[videoRef])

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
        socket?.on("ice:candidate", handleIceCandidate);
        // socket?.on("ice-candidate", async ({ candidate }) => {
        //     try {
        //         // console.log("Received ICE candidate:", candidate);
        //         const peerConnection = peer.getPeer();
        //         if (peerConnection) {
        //             await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
        //             // console.log("Added ICE candidate.");
        //         }
        //     } catch (error) {
        //         console.error("Error adding ICE candidate:", error);
        //     }
        // });
        // In the useEffect where you set up socket listeners, update the ice-candidate handler:
        socket?.on("ice-candidate", async ({ candidate }) => {
            try {
                const peerConnection = peer.getPeer();
                if (peerConnection) {
                    if (peerConnection.remoteDescription) {
                        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
                        console.log("ICE candidate added successfully.");
                    } else {
                        console.warn("Remote description not set, storing candidate for later");
                        if (!window.pendingIceCandidates) {
                            window.pendingIceCandidates = [];
                        }
                        window.pendingIceCandidates.push(candidate);
                    }
                }
            } catch (error) {
                console.error("Error adding ICE candidate:", error);
            }
        });
        socket?.on("message:receive", handleRecieveMessage);
        socket?.on("skip", handleSkipFn);
        socket?.on("error:call", handleError);
        socket?.on("disconnect:call", handleDisconnect);
    
        return () => {
            socket?.off("pair:found", handleNewPair);
            socket?.off("pair:waiting", handlePairWaiting);
            socket?.off("user:added", handleAddUser);
            socket?.off("room:join:success", handleUserJoin);
            socket?.off("user:joined", handleRoomJoin);
            socket?.off("incomming:call", handleIncommingCall);
            socket?.off("call:accepted", handleCallAccepted);
            socket?.off("peer:negotiation:needed", handleNegoNeedIncomming);
            socket?.off("peer:negotiation:final", handleNegoNeedFinal);
            socket?.off("peer:negotiation:final:done", handleNegoFinalDone);
            socket?.off("ice:candidate", handleIceCandidate);
            socket?.off("ice-candidate");
            socket?.off("message:receive", handleRecieveMessage);
            socket?.off("skip", handleSkipFn);
            socket?.off("error:call", handleError);
            socket?.off("disconnect:call", handleDisconnect);
        };
    }, [
        socket,
        handleNewPair,
        handlePairWaiting,
        handleAddUser,
        handleUserJoin,
        handleRoomJoin,
        handleIncommingCall,
        handleCallAccepted,
        handleNegoNeedIncomming,
        handleNegoNeedFinal,
        handleNegoFinalDone,
        handleIceCandidate,
        handleRecieveMessage,
        handleSkipFn,
        handleError,
        handleDisconnect,
    ]);
    
    return (
    <div className="h-screen bg-gradient-to-b from-black to-zinc-900">
        <div className="h-screen max-w-7xl mx-auto p-2 sm:p-4">
            {/* Desktop Layout */}
            <div className="hidden lg:grid grid-cols-2 gap-4 h-full">
                {/* Video and Controls */}
                <div className="grid grid-rows-[0.83fr_0.17fr] gap-4">
                    {/* Remote Video */}
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative">
                        <div className="absolute top-2 left-2 px-3 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full">
                            Remote User
                        </div>
                        <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                        {videoRef ? (
                            <video
                                ref={videoRef}
                                autoPlay
                                muted={false}
                                className="w-full h-full object-cover"
                                style={{ objectFit: 'cover' }}
                            />
                            ) : (
                                <>
                                    <VideoIcon className="h-40 w-40 text-zinc-700" />
                                    <h1>{videoRef ? "Stream available" : "No stream"}</h1>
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
                                        video.srcObject = myStream;
                                        video.play().catch((err) =>
                                            console.error("Error playing video:", err)
                                        );
                                    }
                                }}
                                autoPlay
                                playsInline
                                muted={false}
                                className="w-full h-full object-cover"
                                style={{ backgroundColor: "black", objectFit: 'cover' }} 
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
                                ? '  text-white rounded-tr-none'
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
                                onChange={handleInputChange}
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

            {/* Mobile Layout */}
            <div className="lg:hidden flex flex-col h-full gap-2">
                {/* Remote Video - Full width on mobile */}
                <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative h-[35vh] sm:h-[40vh]">
                    <div className="absolute top-2 left-2 px-2 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full z-10">
                        Remote User
                    </div>
                    <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                    {videoRef ? (
                        <video
                            ref={videoRef}
                            autoPlay
                            muted={false}
                            className="w-full h-full object-cover"
                            style={{ objectFit: 'cover' }}
                        />
                        ) : (
                            <>
                                <VideoIcon className="h-20 w-20 sm:h-32 sm:w-32 text-zinc-700" />
                                <h1 className="text-sm sm:text-base">{videoRef ? "Stream available" : "No stream"}</h1>
                            </>
                        )}
                    </div>
                </div>

                {/* Your Video - Smaller on mobile */}
                <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative h-[20vh] sm:h-[25vh]">
                    <div className="absolute top-2 left-2 px-2 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full z-10">
                        You
                    </div>
                    <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                        {myStream  ? (
                            <video
                            ref={(video) => {
                                if (video) {
                                    video.srcObject = myStream;
                                    video.play().catch((err) =>
                                        console.error("Error playing video:", err)
                                    );
                                }
                            }}
                            autoPlay
                            playsInline
                            muted={false}
                            className="w-full h-full object-cover"
                            style={{ backgroundColor: "black", objectFit: 'cover' }} 
                            />
                        ) : (
                            <>
                            <VideoIcon className="h-12 w-12 sm:h-20 sm:w-20 text-zinc-700" />
                            </>
                        )}
                    </div>
                </div>

                {/* Controls - Horizontal on mobile */}
                <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 p-2 sm:p-3">
                    <div className="flex items-center justify-center space-x-3 sm:space-x-4">
                    <Button 
                        className={`relative group h-10 sm:h-12 px-4 sm:px-6 overflow-hidden transition-all duration-300 ${
                        isStart ? 'bg-red-600 hover:bg-red-700' : 'bg-[#00E8FF] hover:bg-[#00E8FF]/80'
                        } text-white rounded-full`}
                        onClick={handleStartStop}
                    >
                            <div className="relative flex items-center space-x-1 sm:space-x-2">
                                {isPlaying ? <Pause className="h-4 w-4 sm:h-5 sm:w-5" /> : <Play className="h-4 w-4 sm:h-5 sm:w-5" />}
                                <span className="text-sm sm:text-base font-medium">{isPlaying ? 'Stop' : 'Start'}</span>
                            </div>
                        <div className="absolute inset-0 h-full w-full bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                        </Button>
        
                    <Button 
                        className={`relative group h-10 sm:h-12 px-4 sm:px-6 bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white rounded-full overflow-hidden ${!isStart?"cursor-not-allowed":""}`}
                        onClick={handleSkip}
                        disabled={!isStart}
                    >
                            <div className="relative flex items-center space-x-1 sm:space-x-2">
                                <SkipForward className="h-4 w-4 sm:h-5 sm:w-5" />
                                <span className="text-sm sm:text-base font-medium">Skip</span>
                            </div>
                        <div className="absolute inset-0 h-full w-full bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                        </Button>
                    </div>
                </div>

                {/* Chat - Remaining space */}
                <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden flex flex-col flex-1 min-h-0">
                    <div className="flex-1 p-3 sm:p-4 overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
                        <div className="space-y-3 sm:space-y-4">
                            {messages.map((msg, index) => (
                    <div
                        key={index}
                        className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                    >
                        <div
                        className={`p-2 sm:p-3 rounded-lg max-w-[85%] sm:max-w-[80%] break-words text-sm sm:text-base ${
                            msg.sender === 'user'
                            ? '  text-white rounded-tr-none'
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
                    <form onSubmit={handleSendMessage} className="p-3 sm:p-4 border-t border-zinc-800">
                        <div className="flex space-x-2">
                            <Input
                            value={message}
                            onChange={handleInputChange}
                            placeholder="Type a message..."
                            className={`bg-zinc-800 border-zinc-700 text-white text-sm sm:text-base ${!isStart?"cursor-not-allowed":""}`}
                            disabled={!isStart}
                            />
                            <Button type="submit" className={`bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white px-3 sm:px-6 text-sm sm:text-base ${!isStart?"cursor-not-allowed":""}`} disabled={!isStart}>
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
