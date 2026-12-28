import { useEffect, useRef, useState } from 'react';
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
    const [isVideoExpanded, setIsVideoExpanded] = useState(true);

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
        disconnectPeerSafely,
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

    return (
        <div className="h-screen bg-gradient-to-b from-black to-zinc-900 overflow-hidden">
            <div className="h-full max-w-7xl mx-auto p-2 sm:p-4">
                <div className="h-full flex flex-col lg:grid lg:grid-cols-2 gap-3 sm:gap-4">
                    <div className="flex flex-col gap-3 sm:gap-4 order-1 flex-[3] lg:flex-none h-full lg:h-auto">
                        <VideoPanel
                            variant="remote"
                            videoRef={videoRef}
                            isWaitingForPair={isWaitingForPair}
                        />
                        <CallControls
                            isStart={isStart}
                            isWaitingForPair={isWaitingForPair}
                            onStartStop={handleStartStop}
                            onSkip={handleSkip}
                        />
                    </div>

                    <div className="flex flex-col gap-3 sm:gap-4 order-2 flex-[2] lg:flex-none h-full lg:h-auto">
                        <VideoPanel
                            variant="local"
                            videoRef={myVideoRef}
                            stream={myStream}
                            isExpanded={isVideoExpanded}
                            onToggleExpand={() => setIsVideoExpanded((prev) => !prev)}
                        />
                        <ChatPanel
                            messages={messages}
                            message={message}
                            isStart={isStart}
                            messagesEndRef={messagesEndRef}
                            onInputChange={handleInputChange}
                            onSendMessage={handleSendMessage}
                            onScrollToBottom={scrollToBottom}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Room;
