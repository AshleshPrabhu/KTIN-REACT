import axios from 'axios';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../../context/SocketProvider';
import CallControls from '../components/room/CallControls';
import ChatPanel from '../components/room/ChatPanel';
import VideoPanel from '../components/room/VideoPanel';
import { useCallCleanup } from '../hooks/useCallCleanup';
import { useChat } from '../hooks/useChat';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { useMatchmaking } from '../hooks/useMatchmaking';
import { useWebRTCCall } from '../hooks/useWebRTCCall';
import type { RemoteUser } from '../types/room';

function Room() {
    const socket = useSocket();
    const { user } = useCurrentUser();
    const navigate = useNavigate();

    useEffect(() => {
        if (user && socket && !socket.connected) {
            socket.connect();
        }
    }, [user, socket]);

    const [isWaitingForPair, setIsWaitingForPair] = useState(false);
    const [isStart, setIsStart] = useState(false);
    const [ispeer, setIspeer] = useState(true);
    const [remoteUser, setRemoteUser] = useState<RemoteUser | null>(null);
    const [myStream, setMyStream] = useState<MediaStream | null>(null);
    const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

    const videoRef = useRef<HTMLVideoElement | null>(null);
    const myVideoRef = useRef<HTMLVideoElement | null>(null);

    const {
        message,
        messages,
        messagesEndRef,
        handleInputChange,
        handleSendMessage,
        resetMessages,
        clearMessages,
        scrollToBottom,
    } = useChat({ socket, remoteUser });

    const {
        scheduleTimeout,
        stopMediaTracks,
        clearVideoElements,
        disconnectPeerSafely,
        resetCallStorage,
    } = useCallCleanup({
        socket,
        user,
        remoteUser,
        myStream,
        remoteStream,
        videoRef,
        myVideoRef,
    });

    const { handleCallUser, detachPeerListeners } = useWebRTCCall({
        socket,
        remoteUser,
        videoRef,
        myVideoRef,
        myStream,
        setMyStream,
        setRemoteStream,
        setRemoteUser,
        setIsStart,
        setIsWaitingForPair,
        setIspeer,
        resetMessages,
        clearMessages,
        stopMediaTracks,
        clearVideoElements,
        resetCallStorage,
    });

    const { handleStartStop, handleSkip } = useMatchmaking({
        socket,
        user,
        remoteUser,
        isStart,
        isWaitingForPair,
        ispeer,
        setRemoteUser,
        setMyStream,
        setRemoteStream,
        setIsStart,
        setIsWaitingForPair,
        setIspeer,
        resetMessages,
        clearMessages,
        handleCallUser,
        detachPeerListeners,
        stopMediaTracks,
        clearVideoElements,
        disconnectPeerSafely,
        scheduleTimeout,
    });

    const handleLogout = async () => {
        try {
            const backendUrl = 'https://ktin-react.onrender.com';
            await axios.post(
                `${backendUrl}/api/v1/users/logout`,
                {},
                {
                    withCredentials: true,
                }
            );
            if (socket) {
                socket.disconnect();
            }
            navigate('/');
        } catch (error) {
            console.error('Logout failed:', error);
            navigate('/');
        }
    };

    return (
        <div className="h-dvh bg-[#000000] flex flex-col px-6 py-4 pb-6 gap-4 overflow-hidden">
            <header className="flex items-center justify-between flex-shrink-0">
                <span className="text-xl font-semibold text-[#EDEDED]">KTIN</span>
                <button
                    className="text-[#EDEDED] hover:text-white transition-colors min-h-[44px] px-4 border border-[#262626] rounded-md focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                    onClick={handleLogout}
                    aria-label="Log out"
                >
                    Log out
                </button>
            </header>

            <div className="flex-1 grid lg:grid-cols-[minmax(0,1fr)_320px] gap-4 min-h-0">
                <div className="flex flex-col gap-4 min-w-0 min-h-0">
                    <VideoPanel
                        variant="remote"
                        videoRef={videoRef}
                        myVideoRef={myVideoRef}
                        myStream={myStream}
                        isWaitingForPair={isWaitingForPair}
                        isStart={isStart}
                    />
                    <CallControls
                        isStart={isStart}
                        isWaitingForPair={isWaitingForPair}
                        myStream={myStream}
                        onStartStop={handleStartStop}
                        onSkip={handleSkip}
                    />
                </div>

                <div className="min-w-0 min-h-0">
                    <ChatPanel
                        messages={messages}
                        message={message}
                        isStart={isStart}
                        isWaitingForPair={isWaitingForPair}
                        messagesEndRef={messagesEndRef}
                        onInputChange={handleInputChange}
                        onSendMessage={handleSendMessage}
                        onScrollToBottom={scrollToBottom}
                    />
                </div>
            </div>
        </div>
    );
}

export default Room;
