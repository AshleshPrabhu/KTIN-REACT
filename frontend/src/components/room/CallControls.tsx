import type { MouseEvent } from 'react';
import { Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { useState, useEffect } from 'react';

interface CallControlsProps {
    isStart: boolean;
    isWaitingForPair: boolean;
    myStream: MediaStream | null;
    onStartStop: (e: MouseEvent<HTMLButtonElement>) => void;
    onSkip: (e: MouseEvent<HTMLButtonElement>) => void;
}

function CallControls({ isStart, isWaitingForPair, myStream, onStartStop, onSkip }: CallControlsProps) {
    const [isMuted, setIsMuted] = useState(false);
    const [isCameraOff, setIsCameraOff] = useState(false);

    useEffect(() => {
        setIsMuted(false);
        setIsCameraOff(false);
    }, [myStream]);

    const handleMuteToggle = () => {
        if (myStream) {
            const audioTrack = myStream.getAudioTracks()[0];
            if (audioTrack) {
                audioTrack.enabled = !audioTrack.enabled;
                setIsMuted(!audioTrack.enabled);
            }
        }
    };

    const handleCameraToggle = () => {
        if (myStream) {
            const videoTrack = myStream.getVideoTracks()[0];
            if (videoTrack) {
                videoTrack.enabled = !videoTrack.enabled;
                setIsCameraOff(!videoTrack.enabled);
            }
        }
    };

    return (
        <div className="flex items-center justify-center gap-2.5 flex-shrink-0">
            {!isStart && !isWaitingForPair ? (
                <button
                    className="bg-[#FFFFFF] text-[#000000] hover:bg-[#EDEDED] rounded-md h-11 px-10 font-medium focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                    onClick={onStartStop}
                >
                    Start
                </button>
            ) : isWaitingForPair ? (
                <button
                    className="bg-[#FFFFFF] text-[#000000] hover:bg-[#EDEDED] rounded-md h-11 px-10 font-medium focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                    onClick={onStartStop}
                >
                    Cancel
                </button>
            ) : (
                <>
                    <button
                        className="bg-[#0A0A0A] border border-[#262626] text-[#EDEDED] hover:bg-[#1A1A1A] rounded-md h-11 px-5 font-medium flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                        onClick={handleMuteToggle}
                        aria-label={isMuted ? 'Unmute' : 'Mute'}
                    >
                        {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                        <span>{isMuted ? 'Unmute' : 'Mute'}</span>
                    </button>
                    <button
                        className="bg-[#0A0A0A] border border-[#262626] text-[#EDEDED] hover:bg-[#1A1A1A] rounded-md h-11 px-5 font-medium flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                        onClick={handleCameraToggle}
                        aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                    >
                        {isCameraOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                        <span>{isCameraOff ? 'Camera on' : 'Camera off'}</span>
                    </button>
                    <button
                        className="bg-[#FFFFFF] text-[#000000] hover:bg-[#EDEDED] rounded-md h-11 px-10 font-medium focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                        onClick={onSkip}
                        aria-label="Skip to next person"
                    >
                        Next
                    </button>
                    <button
                        className="bg-[#0A0A0A] text-[#FF6166] hover:bg-[#FF6166]/10 rounded-md h-11 px-5 font-medium focus:outline-none focus:ring-2 focus:ring-[#FF6166]"
                        onClick={onStartStop}
                    >
                        Stop
                    </button>
                </>
            )}
        </div>
    );
}

export default CallControls;
