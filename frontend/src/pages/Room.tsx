import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { useSocket } from '../../context/SocketProvider';
import peer from '../../service/peer';
import axios from 'axios';
import { VideoIcon, Play, Pause, SkipForward, X } from 'lucide-react';
import { useState, useRef, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
// import ReactPlayer from 'react-player';
import { useLocation, useNavigate } from 'react-router-dom';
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
    const [isWaitingForPair, setIsWaitingForPair] = useState(false);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    useEffect(() => {
        if (token) {
            localStorage.setItem('token', token);
            // console.log("Token saved to localStorage:", token);
        }
    }, [token]);
    

    // const [isPlaying, setIsPlaying] = useState(false);

    const [isStart, setIsStart] = useState(false);
    const [ispeer, setIspeer] = useState(true);
    const [message, setMessage] = useState('');
    const [remoteUser, setRemoteUser] = useState<{
        id: string;
        email: string;
    } | null>(null);
    const navigate = useNavigate();
    const [messages, setMessages] = useState<Message[]>([
        { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
        {
            text: "I'm good, thanks! Ready for the chat?",
            time: '10:31 AM',
            sender: 'user',
        },
        { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
        {
            text: 'Great! I have some ideas to discuss',
            time: '10:32 AM',
            sender: 'user',
        },
    ]);
    const [user, setUser] = useState<User | null>(null);
    const [myStream, setMyStream] = useState<MediaStream | null>(null);
    const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const socket = useSocket();
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };
    useEffect(() => {
        scrollToBottom();
    }, [messages]);
    const handleStopWaiting = useCallback(() => {
        if (user && socket) {
            console.log('User stopped waiting for pair');
            socket.emit('stop:waiting', { email: user.email });
            setIsWaitingForPair(false);
            setIsStart(false);
            setIspeer(true);
            
            // Reset any flags
            localStorage.setItem('skip', 'false');
            localStorage.setItem('stop', 'false');
            localStorage.removeItem('num');
            localStorage.removeItem('room');
            
            toast.info('Stopped waiting for pair');
        }
    }, [user, socket]);
    const handleWaitingStopped = useCallback(() => {
        console.log('Waiting stopped successfully');
        setIsWaitingForPair(false);
        setIsStart(false);
        setIspeer(true);
        
        // Reset messages to default
        setMessages([
            { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
            {
                text: "I'm good, thanks! Ready for the chat?",
                time: '10:31 AM',
                sender: 'user',
            },
            { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
            {
                text: 'Great! I have some ideas to discuss',
                time: '10:32 AM',
                sender: 'user',
            },
        ]);
    }, []);
    const getCurrentUser = useCallback(async () => {
        try {
            const storedToken = localStorage.getItem('token');
            const backendUrl = 'https://ktin-react.onrender.com';
            console.log('Making API request to:', `${backendUrl}/api/v1/users/get`);

            const user = await axios.get(`${backendUrl}/api/v1/users/get`, {
                headers: {
                    Authorization: `Bearer ${storedToken}`,
                },
                withCredentials: true,
            });

            if (!user.data.success) {
                toast.error('try again');
                navigate('/login');
                return;
            }
            setUser(user.data.user);
        } catch (error: any) {
            console.error('API Error:', error);
            console.error('Error response:', error.response);
            toast.error('Failed to get user data');
            navigate('/login');
        }
    }, [navigate]);
    useEffect(() => {
        getCurrentUser();
    }, [getCurrentUser]);
    const handleSendMessage = useCallback(
        (e: React.FormEvent) => {
            e.preventDefault();

            // console.log("message", messages)
            if (message.trim()) {
                // console.log("send",message)
                const obj: Message = {
                    text: message,
                    time: new Date().toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                    }),
                    sender: 'user',
                };
                setMessages((prevMessages) => [...prevMessages, obj]);
                setMessage('');
                socket?.emit('message:send', { message: obj, to: remoteUser?.id });
            } else {
                toast.error('Please enter a message');
            }
        },
        [message, remoteUser, socket, messages]
    );

    const handleRecieveMessage = useCallback(({ message }: { message: Message }) => {
        // console.log("recieved message", message)
        setMessages((prevMessages) => [
            ...prevMessages,
            { text: message.text, time: message.time, sender: 'remote' },
        ]);
    }, []);
    const myVideoRef = useRef<HTMLVideoElement | null>(null);
    useEffect(() => {
        if (myVideoRef.current && myStream) {
            // console.log("Updating my video stream");
            myVideoRef.current.srcObject = myStream;
            myVideoRef.current.play().catch((err) => console.error('Error playing my video:', err));
        } else if (myVideoRef.current && !myStream) {
            myVideoRef.current.srcObject = null;
        }
    }, [myStream]);

    interface HandleStartStopEvent extends React.MouseEvent<HTMLButtonElement> {}

    const handleStartStop = (e: HandleStartStopEvent) => {
        try {
            // console.log("Start/Stop button clic/ked, current isStart:", isStart);
            e.preventDefault();

            if (!user) {
                console.error('User is undefined. Cannot proceed with start/stop action.');
                return;
            }
            if (isWaitingForPair) {
                handleStopWaiting();
                return;
            }

            if (isStart) {
                // console.log("Stopping call for user:", user.email);
                setIsWaitingForPair(false);
                toast.success('stopping calls ...');
                localStorage.setItem('skip', 'true');
                localStorage.setItem('stop', 'true');

                if (myStream) {
                    myStream.getTracks().forEach((track) => {
                        // console.log(`Stopping ${track.kind} track`);
                        track.stop();
                    });
                    setMyStream(null);
                }

                if (remoteStream) {
                    remoteStream.getTracks().forEach((track) => {
                        track.stop();
                    });
                    setRemoteStream(null);
                }

                if (videoRef.current) {
                    videoRef.current.srcObject = null;
                    videoRef.current.load();
                }

                peer.disconnect();

                const room = localStorage.getItem('room');
                const currentRemoteUser = remoteUser;

                setIsStart(false);
                // setIsPlaying(false);
                setIspeer(true);
                setRemoteUser(null);
                setMessages([
                    { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
                    {
                        text: "I'm good, thanks! Ready for the chat?",
                        time: '10:31 AM',
                        sender: 'user',
                    },
                    { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
                    {
                        text: 'Great! I have some ideas to discuss',
                        time: '10:32 AM',
                        sender: 'user',
                    },
                ]);

                localStorage.removeItem('num');
                localStorage.removeItem('room');

                socket?.emit('disconnect:call', {
                    user: user.email,
                    remote: currentRemoteUser?.id,
                    room: room,
                    isStop: true,
                });

                setTimeout(() => {
                    localStorage.setItem('skip', 'false');
                    localStorage.setItem('stop', 'false');
                    // console.log("Stop cleanup completed, ready for next start");
                }, 500);
            } else {
                // console.log("Starting call for user:", user.email);
                toast.info('started call , finding pair ...');
                localStorage.setItem('skip', 'false');
                localStorage.setItem('stop', 'false');
                localStorage.removeItem('num');
                localStorage.removeItem('room');

                setMessages([]);

                const peerConnection = peer.getPeer();
                if (!peerConnection) {
                    // console.log("Initializing new peer connection for start");
                    peer.init();
                }

                // Add to queue
                // console.log("Adding user to queue:", user);
                socket?.emit('add:queue', user);
            }
        } catch (error) {
            console.error('Error in handleStartStop:', error);
            toast.error('Something went wrong, please try again');
            setIsWaitingForPair(false);
            // Reset to safe state on error
            localStorage.setItem('skip', 'false');
            localStorage.setItem('stop', 'false');
            setIsStart(false);
            // setIsPlaying(false);
            setIspeer(true);
        }
    };
    interface HandleSkipEvent extends React.MouseEvent<HTMLButtonElement> {}

    const handleSkip = useCallback(
        (e: HandleSkipEvent) => {
            // console.log("Skip button clicked", user);
            e.preventDefault();
            toast.success('skipping to next....');
            const currentSkipStatus = localStorage.getItem('skip');
            // console.log("Current skip status:", currentSkipStatus);

            if (currentSkipStatus !== 'true') {
                // console.log("Sending skip request...");
                const room = localStorage.getItem('room');
                socket?.emit('skip', { to: remoteUser?.id, room });
            } else {
                // console.log("Skip already in progress, ignoring...");
            }
        },
        [remoteUser, socket, user]
    );

    const handleSkipFn = ({ room }: { room: string }) => {
        localStorage.removeItem('num');
        const skip = localStorage.getItem('skip');

        // console.log("Skip function called, current skip flag:", skip);

        if (skip === 'false' || skip === null) {
            // console.log("Processing skip...");

            localStorage.setItem('skip', 'true');

            if (videoRef.current) {
                videoRef.current.srcObject = null;
            }

            if (myStream) {
                myStream.getTracks().forEach((track) => {
                    track.stop();
                });
            }
            if (remoteStream) {
                remoteStream.getTracks().forEach((track) => {
                    track.stop();
                });
            }

            peer.disconnect();

            socket?.emit('leave:room', { room });
            localStorage.removeItem('room');

            setMyStream(null);
            setRemoteStream(null);
            setRemoteUser(null);
            setIsStart(false);
            // setIsPlaying(false);
            setIspeer(true);

            setMessages([
                { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
                {
                    text: "I'm good, thanks! Ready for the chat?",
                    time: '10:31 AM',
                    sender: 'user',
                },
                { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
                {
                    text: 'Great! I have some ideas to discuss',
                    time: '10:32 AM',
                    sender: 'user',
                },
            ]);

            setTimeout(() => {
                peer.init();
                // console.log("Peer reinitialized:", peer.getPeer());

                localStorage.setItem('skip', 'false');
                socket?.emit('add:queue', { ...user });
            }, 1000);
        } else {
            // console.log("Skip already processed, ignoring duplicate call");
        }
    };


    const handleMediaPermissionDenied = useCallback(() => {
        console.log('Media permission denied by user');
        
        const room = localStorage.getItem('room');
        if (remoteUser && room) {
            socket?.emit('media:permission:denied', { 
                to: remoteUser.id, 
                room 
            });
        }
        
        setIsStart(false);
        setIsWaitingForPair(false);
        setIspeer(true);
        setRemoteUser(null);
        setMyStream(null);
        setRemoteStream(null);
        
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        if (myVideoRef.current) {
            myVideoRef.current.srcObject = null;
        }
        
        localStorage.removeItem('room');
        localStorage.removeItem('num');
        localStorage.setItem('skip', 'false');
        localStorage.setItem('stop', 'false');
        
        try {
            peer.disconnect();
        } catch (error) {
            console.error('Error disconnecting peer:', error);
        }
        
        setMessages([
            { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
            {
                text: "I'm good, thanks! Ready for the chat?",
                time: '10:31 AM',
                sender: 'user',
            },
            { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
            {
                text: 'Great! I have some ideas to discuss',
                time: '10:32 AM',
                sender: 'user',
            },
        ]);
        
        toast.error('Camera/microphone access denied. Call ended.');
    }, [remoteUser, socket]);

    const handleRemoteMediaPermissionDenied = useCallback(({ room }: { message: string; room: string }) => {
        console.log('Remote user denied media permissions');
        
        setIsStart(false);
        setIsWaitingForPair(false);
        setIspeer(true);
        setRemoteUser(null);
        setMyStream(null);
        setRemoteStream(null);
        
        if (myStream) {
            myStream.getTracks().forEach((track) => {
                track.stop();
            });
        }
        
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        if (myVideoRef.current) {
            myVideoRef.current.srcObject = null;
        }
        
        localStorage.removeItem('room');
        localStorage.removeItem('num');
        localStorage.setItem('skip', 'false');
        localStorage.setItem('stop', 'false');
        
        try {
            peer.disconnect();
        } catch (error) {
            console.error('Error disconnecting peer:', error);
        }
        
        setMessages([
            { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
            {
                text: "I'm good, thanks! Ready for the chat?",
                time: '10:31 AM',
                sender: 'user',
            },
            { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
            {
                text: 'Great! I have some ideas to discuss',
                time: '10:32 AM',
                sender: 'user',
            },
        ]);
        
        toast.error('Other user denied camera/microphone access. Call ended.');
        
        if (room) {
            socket?.emit('leave:room', { room });
        }
    }, [myStream, socket]);

    const handleNewPair = useCallback(
        ({ id, email, room, num }: { id: string; email: string; room: string; num: number }) => {
            // console.log("step 3 done new pair with remote user", id, email, room, num);
            toast.success('pair found');
            setIsWaitingForPair(false);
            let existingNum = localStorage.getItem('num');
            if (!existingNum) {
                localStorage.setItem('num', num.toString());
            }
            const newRemoteUser = { id, email };
            setRemoteUser(newRemoteUser);
            socket?.emit('room:join', {
                room,
                remoteUser: newRemoteUser,
                email: user?.email,
                peerEmail: email,
                num: existingNum ? parseInt(existingNum) : num,
            });
        },
        [socket, user]
    );

    const handleAddUser = useCallback(
        ({ email }: { email: string; socketId: string }) => {
            // setSocketUser({ email, socketId });
            // console.log("step 2 done adding user",email,socketId)
            socket?.emit('find:pair', { email });
        },
        [socket]
    );

    const handleRoomJoin = useCallback(() => {
        // console.log("step 4 done room join")
    }, []);

    const handleCallUser = useCallback(
        async (num: number, remoteUser: { id: string; email: string } | null) => {
            // console.log("step 5 done call user", num, remoteUser);
            if (num === 1 && remoteUser) {
                // console.log("Calling user...");
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({
                        audio: true,
                        video: true,
                    });
                    // console.log("Stream:", stream);
                    const peerConnection = peer.getPeer();
                    if (!peerConnection) {
                        console.warn('PeerConnection is not available.');
                        return;
                    }
                    // console.log("m ",stream)
                    peerConnection.ontrack = (event) => {
                        // console.log("Caller received remote track:", event);
                        const [incomingStream] = event.streams;
                        if (incomingStream) {
                            // console.log("Setting remote stream for caller:", incomingStream);
                            setRemoteStream(incomingStream);
                            setIsStart(true);
                            // setIsPlaying(true);

                            if (videoRef.current) {
                                videoRef.current.srcObject = incomingStream;
                                videoRef.current
                                    .play()
                                    .catch((err) =>
                                        console.error('Error playing remote video:', err)
                                    );
                            }
                        }
                    };
                    stream.getTracks().forEach((track) => {
                        // console.log("tracks from call user")
                        console.log(track);
                        peerConnection?.addTrack(track, stream);
                    });

                    // console.log("Remote User:", remoteUser);
                    // console.log("PeerConnection:", peerConnection);

                    //  Emit ICE candidates to signaling server
                    peerConnection.addEventListener('icecandidate', (event) => {
                        if (event.candidate) {
                            // console.log("Sending ICE candidate from caller:", event.candidate);
                            socket?.emit('ice-candidate', {
                                candidate: event.candidate,
                                to: remoteUser.id,
                            });
                        } else {
                            // console.log("No ICE candidate generated.");
                        }
                    });

                    const offer = await peer.getOffer();
                    setMyStream(stream);
                    setMessages([]);
                    socket?.emit('user:call', { to: remoteUser.id, offer });
                    setIspeer(false);
                } catch (error) {
                    console.error('Error accessing media devices:', error);
                
                    if ((error as any).name === 'NotAllowedError' || (error as any).name === 'PermissionDeniedError') {
                        console.log('User denied camera/microphone permission');
                        handleMediaPermissionDenied();
                        return;
                    } else if ((error as any).name === 'NotReadableError') {
                        toast.error('Camera is being used by another application. Please close other apps and try again.');
                        handleMediaPermissionDenied();
                        return;
                    }else if ((error as any).name === 'NotFoundError') {
                        toast.error('No camera or microphone found. Please connect a camera/microphone and try again.');
                        handleMediaPermissionDenied();
                        return;
                    } else {
                        toast.error('Failed to access camera/microphone. Please check your permissions and try again.');
                        handleMediaPermissionDenied();
                        return;
                    }
                }
            }
        },
        [socket, remoteUser,handleMediaPermissionDenied]
    );
    const handleUserJoin = useCallback(
        ({
            num,
            remoteUser,
            room,
        }: {
            message: string;
            participants: string[];
            num: number;
            remoteUser: { id: string; email: string };
            room: string;
        }) => {
            try {
                // console.log("step 5 done user join", message, participants,num);
                // console.log("num",num)
                localStorage.setItem('room', room);
                handleCallUser(num, remoteUser);
            } catch (error) {
                socket?.emit('error:call');
            }
        },
        [handleCallUser, socket]
    );
    const handleIncommingCall = useCallback(
        async ({
            id,
            offer,
            email,
        }: {
            id: string;
            offer: RTCSessionDescriptionInit;
            email: string;
        }) => {
            // console.log("step 6 done incoming call", id, offer, email);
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

                peerConnection.ontrack = (event) => {
                    // console.log("Callee received remote track:", event);
                    const [incomingStream] = event.streams;
                    if (incomingStream) {
                        // console.log("Setting remote stream for callee:", incomingStream);
                        setRemoteStream(incomingStream);

                        if (videoRef.current) {
                            videoRef.current.srcObject = incomingStream;
                            videoRef.current
                                .play()
                                .catch((err) => console.error('Error playing remote video:', err));
                        }
                    }
                };

                mockStream.getTracks().forEach((track) => {
                    // console.log("Adding track from callee:", track);
                    peerConnection.addTrack(track, mockStream);
                });

                const ans = await peer.getAnswer(offer);
                if (!ans) {
                    throw new Error('Failed to create answer');
                }

                processPendingIceCandidates();
                peerConnection.addEventListener('icecandidate', (event) => {
                    if (event.candidate) {
                        socket?.emit('ice-candidate', {
                            candidate: event.candidate,
                            to: id,
                        });
                    }
                });

                setMyStream(mockStream);
                setIsStart(true);
                // setIsPlaying(true);
                setMessages([]);
                socket?.emit('call:accepted', { to: id, ans });
                setIspeer(false);
            } catch (error) {
                console.error('Error handling incoming call:', error);
                if ((error as any).name === 'NotAllowedError' || (error as any).name === 'PermissionDeniedError') {
                    console.log('User denied camera/microphone permission during incoming call');
                    handleMediaPermissionDenied();
                    return;
                } else if ((error as any).name === 'NotReadableError') {
                    toast.error('Camera is being used by another application. Please close other apps and try again.');
                    handleMediaPermissionDenied();
                    return;
                } else if ((error as any).name === 'NotFoundError') {
                    toast.error('No camera or microphone found. Please connect a camera/microphone and try again.');
                    handleMediaPermissionDenied();
                    return;
                } else {
                    toast.error('Failed to access camera/microphone. Please check your permissions and try again.');
                    handleMediaPermissionDenied();
                    return;
                }
            }
        },
        [socket, remoteUser,handleMediaPermissionDenied]
    );

    const sendStreams = useCallback(() => {
        if (!myStream) {
            console.warn('myStream is null. Cannot send tracks.');
            return;
        }
        // console.log("Local stream tracks:", myStream?.getTracks());

        const peerConnection = peer.getPeer();
        if (!peerConnection) {
            console.warn('PeerConnection is not available.');
            return;
        }

        myStream.getTracks().forEach((track) => {
            const sender = peerConnection.getSenders().find((s) => s.track?.kind === track.kind);

            if (sender) {
                // console.log(`Replacing ${track.kind} track...`);
                sender.replaceTrack(track);
            } else {
                // console.log(`Adding ${track.kind} track...`);
                peerConnection.addTrack(track, myStream);
            }
        });

        // console.log("All tracks sent:", myStream.getTracks());
    }, [myStream]);

    const handleCallAccepted = useCallback(
        async ({ ans }: { id: string; ans: RTCSessionDescriptionInit; email: string }) => {
            // console.log("Step 7: Call accepted", id, ans, email);

            try {
                const peerConnection = peer.getPeer();
                if (!peerConnection) {
                    console.error('PeerConnection not available');
                    return;
                }

                const signalingState = peerConnection.signalingState;
                // console.log("Current signaling state:", signalingState);

                if (signalingState === 'have-local-offer') {
                    // Set the remote description (answer from callee)
                    await peer.setLocalDescription(ans);
                    // console.log("Call accepted and remote description set successfully");
                    setIsStart(true);
                    setIspeer(false);
                    negoFn();
                } else {
                    console.warn(
                        `Cannot accept call. Current signaling state: ${signalingState}, expected: have-local-offer`
                    );
                    // Try to recover by creating a new offer
                    if (signalingState === 'stable') {
                        // console.log("Connection is stable, creating new offer...");
                        const offer = await peer.getOffer();
                        if (offer && remoteUser) {
                            socket?.emit('user:call', { to: remoteUser.id, offer });
                        }
                    }
                }
            } catch (error) {
                console.error('Error handling call accepted:', error);
                socket?.emit('error:call');
            }
        },
        [myStream, remoteUser, socket]
    );

    const isNegotiatingRef = useRef(false); // Prevent duplicate negotiations

    const handleNegoNeeded = useCallback(async () => {
        if (isNegotiatingRef.current) {
            // console.log("Negotiation already in progress, skipping...");
            return;
        }
        isNegotiatingRef.current = true;
        // console.log("step 88 done negotiation needed");
        const peerConnection = peer.getPeer();
        if (!peerConnection || !peerConnection.localDescription) {
            // console.log("peerConnection or localDescription not ready yet");
            isNegotiatingRef.current = false;
            return;
        }

        try {
            const offer = await peer.getOffer();
            // console.log("Offer", offer);
            if (offer) {
                socket?.emit('peer:negotiation:needed', { offer, to: remoteUser?.id });
            } else {
                console.error('Offer is undefined');
            }
        } catch (error) {
            console.error('Error creating offer:', error);
        } finally {
            isNegotiatingRef.current = false;
        }
    }, [remoteUser, socket]);

    const negoFn = useCallback(() => {
        const peerConnection = peer.getPeer();

        if (!peerConnection) return;

        const onNegotiationNeeded = () => {
            // console.log("negotiationneeded event fired");
            handleNegoNeeded();
        };

        peerConnection.addEventListener('negotiationneeded', onNegotiationNeeded);

        return () => {
            // console.log("Removing negotiationneeded listener");
            peerConnection.removeEventListener('negotiationneeded', onNegotiationNeeded);
        };
    }, [handleNegoNeeded]);

    useEffect(() => {
        const cleanup = negoFn();
        return cleanup;
    }, [negoFn]);

    const handleNegoNeedIncomming = useCallback(
        async ({ id, offer }: { id: string; offer: RTCSessionDescriptionInit; email: string }) => {
            // console.log("step 9 done negotiation incom needed",offer);
            const ans = await peer.getAnswer(offer);
            // console.log(email)
            // console.log("my stream",myStream)
            // sendStreams()
            // remote()
            // getTracks()
            socket?.emit('peer:negotiation:done', { to: id, ans });
        },
        [socket, myStream]
    );

    const handlePairWaiting = useCallback(
        ({ email }: { email: string }) => {
            if (ispeer) {
                // console.log("pair waiting",ispeer);
                setIsWaitingForPair(true);
                setTimeout(() => {
                    if (ispeer && isWaitingForPair) socket?.emit('find:pair', { email });
                }, 3000);
            }
        },
        [ispeer,socket,isWaitingForPair]
    );

    const handleNegoNeedFinal = useCallback(
        async ({ ans }: { ans: RTCSessionDescriptionInit }) => {
            // console.log("step 10 done negotiation final");
            await peer.setLocalDescription(ans);
            // sendStreams();
            // remote()
            // getTracks()
            socket?.emit('peer:negotiation:final:done', { to: remoteUser?.id });
            // setIsPlaying(true);
        },
        [sendStreams, remoteUser]
    );

    const getTracks = useCallback(() => {
        // console.log("get tracks")
        const peerConnection = peer.getPeer();
        if (!peerConnection) {
            console.warn('PeerConnection not available.');
            return;
        }

        // console.log("PeerConnection found:", peerConnection);

        peerConnection.ontrack = (ev: RTCTrackEvent) => {
            const [remoteStream] = ev.streams;
            // console.log("Received remote stream:", remoteStream);

            if (remoteStream) {
                setIsStart(true);
                remoteStream.getTracks().forEach((track) => {
                    // console.log(`Remote Track received: ${track.kind}, enabled: ${track.enabled}`);
                    if (track.kind === 'video') {
                        track.enabled = true;
                    }
                });

                // Update the video reference with the remote stream
                if (videoRef.current) {
                    videoRef.current.srcObject = remoteStream;
                    videoRef.current
                        .play()
                        .catch((err) => console.error('Error playing remote video:', err));
                }

                setRemoteStream((prevStream) => {
                    if (prevStream !== remoteStream) {
                        // console.log("Updating remote stream...");
                        return remoteStream;
                    }
                    return prevStream;
                });
            }
        };
    }, [peer]);

    const handleNegoFinalDone = useCallback(() => {
        // console.log("step 12 done negotiation final done");
        getTracks();
        // setIsPlaying(true);
    }, [getTracks]);
    const handleIceCandidate = useCallback(({ candidate }: { candidate: RTCIceCandidateInit }) => {
        const peerConnection = peer.getPeer();
        if (!peerConnection) {
            console.warn('PeerConnection is not available.');
            return;
        }

        // Check if remote description is set before adding candidates
        if (peerConnection.remoteDescription) {
            peerConnection
                .addIceCandidate(new RTCIceCandidate(candidate))
                .then(() => console.log('ICE candidate added successfully.'))
                .catch((err) => console.error('Error adding ICE candidate:', err));
        } else {
            // Store candidate for later use
            console.warn('Remote description not set yet. Storing ICE candidate for later.');

            // You can store candidates in a queue and add them after remote description is set
            if (!window.pendingIceCandidates) {
                window.pendingIceCandidates = [];
            }
            window.pendingIceCandidates.push(candidate);
        }
    }, []);

    const processPendingIceCandidates = useCallback(() => {
        const peerConnection = peer.getPeer();
        if (peerConnection && peerConnection.remoteDescription && window.pendingIceCandidates) {
            console.log('Processing pending ICE candidates...');
            window.pendingIceCandidates.forEach((candidate: RTCIceCandidateInit) => {
                peerConnection
                    .addIceCandidate(new RTCIceCandidate(candidate))
                    .then(() => console.log('Pending ICE candidate added successfully.'))
                    .catch((err) => console.error('Error adding pending ICE candidate:', err));
            });
            window.pendingIceCandidates = [];
        }
    }, []);

    const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        setMessage(e.target.value);
    }, []);

    const handleError = useCallback(() => {
        peer.disconnect();
        localStorage.removeItem('num');
        setMyStream(null);
        setRemoteStream(null);
        setRemoteUser(null);
        setIsStart(false);
        // setIsPlaying(false)
        setIspeer(true);
        setMessages([
            { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
            {
                text: "I'm good, thanks! Ready for the chat?",
                time: '10:31 AM',
                sender: 'user',
            },
            { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
            {
                text: 'Great! I have some ideas to discuss',
                time: '10:32 AM',
                sender: 'user',
            },
        ]);
        socket?.emit('find:pair', { email: user?.email });
    }, [socket, user]);

    const handleDisconnect = useCallback(() => {
        const stop = localStorage.getItem('stop');
        // console.log("Disconnect handler called, stop flag:", stop);

        if (stop === 'false' || stop === null) {
            // console.log("Processing disconnect from remote user");

            localStorage.setItem('stop', 'true');

            if (myStream) {
                myStream.getTracks().forEach((track) => {
                    track.stop();
                });
                setMyStream(null);
            }

            if (remoteStream) {
                remoteStream.getTracks().forEach((track) => {
                    track.stop();
                });
                setRemoteStream(null);
            }

            if (videoRef.current) {
                videoRef.current.srcObject = null;
                videoRef.current.load();
            }

            peer.disconnect();

            const room = localStorage.getItem('room');
            if (room) {
                socket?.emit('leave:room', { room });
            }
            localStorage.removeItem('num');
            localStorage.removeItem('room');

            setRemoteUser(null);
            setIsStart(false);
            // setIsPlaying(false);
            setIspeer(true);
            setMessages([
                { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
                {
                    text: "I'm good, thanks! Ready for the chat?",
                    time: '10:31 AM',
                    sender: 'user',
                },
                { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
                {
                    text: 'Great! I have some ideas to discuss',
                    time: '10:32 AM',
                    sender: 'user',
                },
            ]);

            setTimeout(() => {
                localStorage.setItem('skip', 'false');
                localStorage.setItem('stop', 'false');
            }, 500);

            toast.info('Other user disconnected');
        } else {
            // console.log("Ignoring disconnect - this was from our own stop action");
        }
    }, [socket, myStream, remoteStream, videoRef]);

    useEffect(() => {
        console.log('videoRef');
        console.log(videoRef);
    }, [videoRef]);
    const handleUserDisconnectedAutoSkip = useCallback(
        ({ room, reason }: { message: string; room: string; reason: string }) => {
            // console.log("User disconnected, auto-skipping:", message, reason);

            switch (reason) {
                case 'reload':
                    toast.info('Other user refreshed their page. Finding new partner...');
                    break;
                case 'stop':
                    toast.info('Other user stopped the call. Finding new partner...');
                    break;
                case 'browser_close':
                    toast.info('Other user closed their browser. Finding new partner...');
                    break;
                case 'disconnect':
                default:
                    toast.info('Other user disconnected. Finding new partner...');
                    break;
            }

            setTimeout(() => {
                handleSkipFn({ room });
            }, 1000);
        },
        [handleSkipFn]
    );

    useEffect(() => {
        const handleBeforeUnload = () => {
            // console.log("Page about to unload/reload, cleaning up...");

            const room = localStorage.getItem('room');
            const currentRemoteUser = remoteUser;

            localStorage.removeItem('room');
            localStorage.removeItem('num');
            localStorage.setItem('skip', 'false');
            localStorage.setItem('stop', 'false');

            if (myStream) {
                myStream.getTracks().forEach((track) => {
                    try {
                        track.stop();
                    } catch (error) {
                        console.error('Error stopping track:', error);
                    }
                });
            }

            if (remoteStream) {
                remoteStream.getTracks().forEach((track) => {
                    try {
                        track.stop();
                    } catch (error) {
                        console.error('Error stopping remote track:', error);
                    }
                });
            }

            if (videoRef.current) {
                videoRef.current.srcObject = null;
            }
            if (myVideoRef.current) {
                myVideoRef.current.srcObject = null;
            }

            try {
                peer.disconnect();
            } catch (error) {
                console.error('Error disconnecting peer:', error);
            }

            if (currentRemoteUser && room && socket?.connected) {
                try {
                    socket.emit('browser:closing', {
                        user: user?.email,
                        remote: currentRemoteUser.id,
                        room: room,
                    });

                    socket.emit('disconnect:call', {
                        user: user?.email,
                        remote: currentRemoteUser.id,
                        room: room,
                        isReload: true,
                    });

                    // Leave room
                    socket.emit('leave:room', { room });
                } catch (error) {
                    console.error('Error notifying backend:', error);
                }
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        window.addEventListener('unload', handleBeforeUnload);

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            window.removeEventListener('unload', handleBeforeUnload);
        };
    }, [isStart, remoteUser, user, myStream, remoteStream, socket]);

    useEffect(() => {
        socket?.on('pair:found', handleNewPair);
        socket?.on('pair:waiting', handlePairWaiting);
        socket?.on('user:added', handleAddUser);
        socket?.on('room:join:success', handleUserJoin);
        socket?.on('user:joined', handleRoomJoin);
        socket?.on('incomming:call', handleIncommingCall);
        socket?.on('call:accepted', handleCallAccepted);
        socket?.on('peer:negotiation:needed', handleNegoNeedIncomming);
        socket?.on('peer:negotiation:final', handleNegoNeedFinal);
        socket?.on('peer:negotiation:final:done', handleNegoFinalDone);
        socket?.on('ice:candidate', handleIceCandidate);
        socket?.on('user:disconnected:auto_skip', handleUserDisconnectedAutoSkip);
        socket?.on('ice-candidate', async ({ candidate }) => {
            try {
                const peerConnection = peer.getPeer();
                if (peerConnection) {
                    if (peerConnection.remoteDescription) {
                        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
                        console.log('ICE candidate added successfully.');
                    } else {
                        console.warn('Remote description not set, storing candidate for later');
                        if (!window.pendingIceCandidates) {
                            window.pendingIceCandidates = [];
                        }
                        window.pendingIceCandidates.push(candidate);
                    }
                }
            } catch (error) {
                console.error('Error adding ICE candidate:', error);
            }
        });
        socket?.on('message:receive', handleRecieveMessage);
        socket?.on('skip', handleSkipFn);
        socket?.on('error:call', handleError);
        socket?.on('disconnect:call', handleDisconnect);
        socket?.on('waiting:stopped', handleWaitingStopped); 
        socket?.on('media:permission:denied:remote', handleRemoteMediaPermissionDenied); 
        
        return () => {
            socket?.off('pair:found', handleNewPair);
            socket?.off('pair:waiting', handlePairWaiting);
            socket?.off('user:added', handleAddUser);
            socket?.off('room:join:success', handleUserJoin);
            socket?.off('user:joined', handleRoomJoin);
            socket?.off('incomming:call', handleIncommingCall);
            socket?.off('call:accepted', handleCallAccepted);
            socket?.off('peer:negotiation:needed', handleNegoNeedIncomming);
            socket?.off('peer:negotiation:final', handleNegoNeedFinal);
            socket?.off('peer:negotiation:final:done', handleNegoFinalDone);
            socket?.off('ice:candidate', handleIceCandidate);
            socket?.off('ice-candidate');
            socket?.off('message:receive', handleRecieveMessage);
            socket?.off('skip', handleSkipFn);
            socket?.off('error:call', handleError);
            socket?.off('disconnect:call', handleDisconnect);
            socket?.off('user:disconnected:auto_skip', handleUserDisconnectedAutoSkip);
            socket?.off('waiting:stopped', handleWaitingStopped); // Add this line
            socket?.off('media:permission:denied:remote', handleRemoteMediaPermissionDenied); // Add this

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
        handleWaitingStopped,
        handleRemoteMediaPermissionDenied
    ]);
    const LoadingSpinner = () => (
        <div className="flex flex-col items-center justify-center space-y-4">
            <div className="relative">
                <div className="w-12 h-12 border-4 border-zinc-600 border-t-[#00E8FF] rounded-full animate-spin"></div>
            </div>
            <div className="text-center">
                <p className="text-sm sm:text-base lg:text-lg text-zinc-300 font-medium">
                    Finding pair...
                </p>
                <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                    Please wait while we connect you
                </p>
            </div>
        </div>
    );
    // return (
    //     <div className="h-screen bg-gradient-to-b from-black to-zinc-900 overflow-hidden">
    //         <div className="h-full max-w-7xl mx-auto p-2 sm:p-4">
    //             <div className="h-full flex flex-col lg:grid lg:grid-cols-2 gap-3 sm:gap-4">
    //                 <div className="flex flex-col lg:grid lg:grid-rows-[0.88fr_0.12fr] gap-3 sm:gap-4 order-1 flex-[3] lg:flex-none">
    //                     <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative flex-1 lg:h-full min-h-[280px] sm:min-h-[320px] lg:min-h-0">
    //                         <div className="absolute top-3 left-3 px-3 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full z-10">
    //                             Remote User
    //                         </div>
    //                         <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
    //                             {videoRef ? (
    //                                 <video
    //                                     ref={videoRef}
    //                                     autoPlay
    //                                     muted={false}
    //                                     className="w-full h-full object-cover"
    //                                 />
    //                             ) : (
    //                                 <div className="flex flex-col items-center justify-center text-zinc-400">
    //                                     <VideoIcon className="h-16 w-16 sm:h-24 sm:w-24 lg:h-40 lg:w-40 text-zinc-700" />
    //                                     <p className="text-sm sm:text-base lg:text-lg mt-3 lg:mt-4">
    //                                         No video stream
    //                                     </p>
    //                                 </div>
    //                             )}
    //                         </div>
    //                     </div>

    //                     <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden shrink-0">
    //                         <div className="flex items-center justify-center space-x-3 sm:space-x-4 lg:space-x-6 h-full min-h-[60px] sm:min-h-[70px] lg:min-h-[80px] px-3 sm:px-4 lg:px-6">
    //                             {/* Start/Stop Button */}
    //                             <Button
    //                                 className={`relative group h-10 sm:h-11 lg:h-12 px-3 sm:px-4 lg:px-6 overflow-hidden transition-all duration-300 ${
    //                                     isStart
    //                                         ? 'bg-red-600 hover:bg-red-700'
    //                                         : 'bg-[#00E8FF] hover:bg-[#00E8FF]/80'
    //                                 } text-white rounded-full min-w-[70px] sm:min-w-[90px] lg:min-w-[120px] flex-shrink-0`}
    //                                 onClick={handleStartStop}
    //                             >
    //                                 <div className="relative flex items-center justify-center space-x-1 sm:space-x-2">
    //                                     {isStart ? (
    //                                         <Pause className="h-3 w-3 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
    //                                     ) : (
    //                                         <Play className="h-3 w-3 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
    //                                     )}
    //                                     <span className="text-xs sm:text-sm lg:text-base font-medium whitespace-nowrap">
    //                                         {isStart ? 'Stop' : 'Start'}
    //                                     </span>
    //                                 </div>
    //                             </Button>

    //                             {/* Skip Button */}
    //                             <Button
    //                                 className={`relative group h-10 sm:h-11 lg:h-12 px-3 sm:px-4 lg:px-6 bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white rounded-full overflow-hidden min-w-[70px] sm:min-w-[90px] lg:min-w-[120px] flex-shrink-0 transition-all duration-300 ${
    //                                     !isStart ? 'cursor-not-allowed opacity-50' : ''
    //                                 }`}
    //                                 onClick={handleSkip}
    //                                 disabled={!isStart}
    //                             >
    //                                 <div className="relative flex items-center justify-center space-x-1 sm:space-x-2">
    //                                     <SkipForward className="h-3 w-3 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
    //                                     <span className="text-xs sm:text-sm lg:text-base font-medium whitespace-nowrap">
    //                                         Skip
    //                                     </span>
    //                                 </div>
    //                             </Button>
    //                         </div>
    //                     </div>
    //                 </div>

    //                 <div className="flex flex-col lg:grid lg:grid-rows-[0.40fr_0.60fr] gap-3 sm:gap-4 order-2 flex-[2] lg:flex-none">
                        
    //                     <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative h-24 sm:h-28 lg:h-full shrink-0">
    //                         <div className="absolute top-2 left-2 px-2 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full z-10">
    //                             You
    //                         </div>
    //                         <div className="w-full h-full bg-zinc-800 mobile-video-container video-container-desktop scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
    //                             <div className="min-h-full flex items-center justify-center">
    //                                 {myStream ? (
    //                                     <video
    //                                         ref={myVideoRef}
    //                                         autoPlay
    //                                         playsInline
    //                                         muted={true}
    //                                         className="w-full h-auto min-h-full object-cover touch-manipulation"
    //                                         style={{
    //                                             minHeight: '100%',
    //                                             WebkitOverflowScrolling: 'touch',
    //                                             cursor: 'grab'
    //                                         }}
    //                                         onMouseDown={(e) => {
    //                                             const video = e.currentTarget;
    //                                             video.style.cursor = 'grabbing';
    //                                         }}
    //                                         onMouseUp={(e) => {
    //                                             const video = e.currentTarget;
    //                                             video.style.cursor = 'grab';
    //                                         }}
    //                                         onMouseLeave={(e) => {
    //                                             const video = e.currentTarget;
    //                                             video.style.cursor = 'grab';
    //                                         }}
    //                                     />
    //                                 ) : (
    //                                     <VideoIcon className="h-6 w-6 sm:h-8 sm:w-8 lg:h-24 lg:w-24 text-zinc-700" />
    //                                 )}
    //                             </div>
    //                         </div>
    //                     </div>

    //                     <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden flex flex-col flex-1 min-h-0 max-h-[200px] sm:max-h-[240px] lg:max-h-none">
    //                         <div className="flex-1 p-2 sm:p-3 lg:p-4 overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent min-h-0">
    //                             <div className="space-y-2 lg:space-y-3">
    //                                 {messages.map((msg, index) => (
    //                                     <div
    //                                         key={index}
    //                                         className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
    //                                     >
    //                                         <div
    //                                             className={`p-2 rounded-lg max-w-[85%] lg:max-w-[80%] break-words text-xs sm:text-sm lg:text-base ${
    //                                                 msg.sender === 'user'
    //                                                     ? 'bg-[#00E8FF] text-white rounded-tr-none'
    //                                                     : 'bg-zinc-800 text-white rounded-tl-none'
    //                                             }`}
    //                                         >
    //                                             {msg.text}
    //                                         </div>
    //                                         <span className="text-xs text-zinc-500 mt-1">
    //                                             {msg.time}
    //                                         </span>
    //                                     </div>
    //                                 ))}
    //                                 <div ref={messagesEndRef} />
    //                             </div>
    //                         </div>

    //                         <form
    //                             onSubmit={handleSendMessage}
    //                             className="p-2 sm:p-3 lg:p-4 border-t border-zinc-800 bg-zinc-900/30 shrink-0"
    //                         >
    //                             <div className="flex space-x-2">
    //                                 <Input
    //                                     value={message}
    //                                     onChange={handleInputChange}
    //                                     placeholder="Type a message..."
    //                                     className={`bg-zinc-800 border-zinc-700 text-white text-xs sm:text-sm lg:text-base placeholder:text-zinc-500 h-8 sm:h-9 lg:h-10 ${!isStart ? 'cursor-not-allowed opacity-50' : ''}`}
    //                                     disabled={!isStart}
    //                                 />
    //                                 <Button
    //                                     type="submit"
    //                                     className={`bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white px-3 sm:px-4 lg:px-6 text-xs sm:text-sm lg:text-base font-medium min-w-[50px] sm:min-w-[60px] lg:min-w-[70px] h-8 sm:h-9 lg:h-10 shrink-0 ${!isStart ? 'cursor-not-allowed opacity-50' : ''}`}
    //                                     disabled={!isStart}
    //                                 >
    //                                     Send
    //                                 </Button>
    //                             </div>
    //                         </form>
    //                     </div>
    //                 </div>
    //             </div>
    //         </div>
    //     </div>
    // );

    // Update the main layout structure in your return statement
return (
    <div className="h-screen bg-gradient-to-b from-black to-zinc-900 overflow-hidden">
        <div className="h-full max-w-7xl mx-auto p-2 sm:p-4">
            <div className="h-full flex flex-col lg:grid lg:grid-cols-2 gap-3 sm:gap-4">
                {/* Left Column - Remote Video and Controls */}
                <div className="flex flex-col gap-3 sm:gap-4 order-1 flex-[3] lg:flex-none h-full lg:h-auto">
                    {/* Remote Video Section - Fixed Height */}
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative flex-1 min-h-[250px] max-h-[calc(100vh-140px)] lg:h-[calc(100vh-140px)]">
                        <div className="absolute top-3 left-3 px-3 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full z-10">
                            Remote User
                        </div>
                        <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                            {
                            isWaitingForPair ? (
                                <LoadingSpinner />
                            ) :
                            videoRef ? (
                                <video
                                    ref={videoRef}
                                    autoPlay
                                    muted={false}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <div className="flex flex-col items-center justify-center text-zinc-400">
                                    <VideoIcon className="h-16 w-16 sm:h-24 sm:w-24 lg:h-40 lg:w-40 text-zinc-700" />
                                    <p className="text-sm sm:text-base lg:text-lg mt-3 lg:mt-4">
                                        No video stream
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Controls Section - Fixed Height */}
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden flex-shrink-0 h-[60px] sm:h-[70px] lg:h-[80px]">
                        <div className="flex items-center justify-center space-x-3 sm:space-x-4 lg:space-x-6 h-full px-3 sm:px-4 lg:px-6">
                            {/* Start/Stop Button */}
                            <Button
                                className={`relative group h-10 sm:h-11 lg:h-12 px-3 sm:px-4 lg:px-6 overflow-hidden transition-all duration-300 ${
                                    isWaitingForPair
                                        ? 'bg-red-500 hover:bg-red-600'  
                                        : isStart
                                        ? 'bg-red-600 hover:bg-red-700'  
                                        : 'bg-[#00E8FF] hover:bg-[#00E8FF]/80' 
                                } text-white rounded-full min-w-[70px] sm:min-w-[90px] lg:min-w-[120px] flex-shrink-0`}
                                onClick={handleStartStop}
                            >
                                <div className="relative flex items-center justify-center space-x-1 sm:space-x-2">
                                    {isWaitingForPair ? (
                                        <X className="h-3 w-3 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
                                    ) : isStart ? (
                                        <Pause className="h-3 w-3 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
                                    ) : (
                                        <Play className="h-3 w-3 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
                                    )}
                                    <span className="text-xs sm:text-sm lg:text-base font-medium whitespace-nowrap">
                                        {isWaitingForPair ? 'Stop Waiting' : isStart ? 'Stop' : 'Start'}
                                    </span>
                                </div>
                            </Button>

                            {/* Skip Button */}
                            <Button
                                className={`relative group h-10 sm:h-11 lg:h-12 px-3 sm:px-4 lg:px-6 bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white rounded-full overflow-hidden min-w-[70px] sm:min-w-[90px] lg:min-w-[120px] flex-shrink-0 transition-all duration-300 ${
                                    !isStart ? 'cursor-not-allowed opacity-50' : ''
                                }`}
                                onClick={handleSkip}
                                disabled={!isStart}
                            >
                                <div className="relative flex items-center justify-center space-x-1 sm:space-x-2">
                                    <SkipForward className="h-3 w-3 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
                                    <span className="text-xs sm:text-sm lg:text-base font-medium whitespace-nowrap">
                                        Skip
                                    </span>
                                </div>
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Right Column - Your Video and Chat */}
                <div className="flex flex-col gap-3 sm:gap-4 order-2 flex-[2] lg:flex-none h-full lg:h-auto">
                    {/* Your Video Section - Fixed Height */}
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative h-[120px] sm:h-[140px] lg:h-[200px] flex-shrink-0">
                        <div className="absolute top-2 left-2 px-2 py-1 bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full z-10">
                            You
                        </div>
                        <div className="w-full h-full bg-zinc-800 mobile-video-container video-container-desktop scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
                            <div className="min-h-full flex items-center justify-center">
                                {myStream ? (
                                    <video
                                        ref={myVideoRef}
                                        autoPlay
                                        playsInline
                                        muted={true}
                                        className="w-full h-auto min-h-full object-cover touch-manipulation"
                                        style={{
                                            minHeight: '100%',
                                            WebkitOverflowScrolling: 'touch',
                                            cursor: 'grab'
                                        }}
                                        onMouseDown={(e) => {
                                            const video = e.currentTarget;
                                            video.style.cursor = 'grabbing';
                                        }}
                                        onMouseUp={(e) => {
                                            const video = e.currentTarget;
                                            video.style.cursor = 'grab';
                                        }}
                                        onMouseLeave={(e) => {
                                            const video = e.currentTarget;
                                            video.style.cursor = 'grab';
                                        }}
                                    />
                                ) : (
                                    <VideoIcon className="h-6 w-6 sm:h-8 sm:w-8 lg:h-24 lg:w-24 text-zinc-700" />
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Chat Section - Fill Remaining Space */}
                    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden flex flex-col flex-1 min-h-0">
                        <div className="flex-1 p-2 sm:p-3 lg:p-4 overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent min-h-0">
                            <div className="space-y-2 lg:space-y-3">
                                {messages.map((msg, index) => (
                                    <div
                                        key={index}
                                        className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                                    >
                                        <div
                                            className={`p-2 rounded-lg max-w-[85%] lg:max-w-[80%] break-words text-xs sm:text-sm lg:text-base ${
                                                msg.sender === 'user'
                                                    ? 'bg-[#00E8FF] text-white rounded-tr-none'
                                                    : 'bg-zinc-800 text-white rounded-tl-none'
                                            }`}
                                        >
                                            {msg.text}
                                        </div>
                                        <span className="text-xs text-zinc-500 mt-1">
                                            {msg.time}
                                        </span>
                                    </div>
                                ))}
                                <div ref={messagesEndRef} />
                            </div>
                        </div>

                        <form
                            onSubmit={handleSendMessage}
                            className="p-2 sm:p-3 lg:p-4 border-t border-zinc-800 bg-zinc-900/30 flex-shrink-0"
                        >
                            <div className="flex space-x-2">
                                <Input
                                    value={message}
                                    onChange={handleInputChange}
                                    placeholder="Type a message..."
                                    className={`bg-zinc-800 border-zinc-700 text-white text-xs sm:text-sm lg:text-base placeholder:text-zinc-500 h-8 sm:h-9 lg:h-10 ${!isStart ? 'cursor-not-allowed opacity-50' : ''}`}
                                    disabled={!isStart}
                                />
                                <Button
                                    type="submit"
                                    className={`bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white px-3 sm:px-4 lg:px-6 text-xs sm:text-sm lg:text-base font-medium min-w-[50px] sm:min-w-[60px] lg:min-w-[70px] h-8 sm:h-9 lg:h-10 shrink-0 ${!isStart ? 'cursor-not-allowed opacity-50' : ''}`}
                                    disabled={!isStart}
                                >
                                    Send
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    </div>
);
}

export default Room;
