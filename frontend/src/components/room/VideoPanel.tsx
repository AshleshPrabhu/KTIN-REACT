import type { MutableRefObject } from 'react';
import WaitingState from './WaitingState';

interface VideoPanelProps {
    variant: 'remote';
    videoRef: MutableRefObject<HTMLVideoElement | null>;
    myVideoRef: MutableRefObject<HTMLVideoElement | null>;
    myStream: MediaStream | null;
    isWaitingForPair: boolean;
    isStart: boolean;
}

function VideoPanel({ videoRef, myVideoRef, myStream, isWaitingForPair, isStart }: VideoPanelProps) {
    return (
        <div className="relative flex-1 bg-[#0A0A0A] border border-[#262626] rounded-lg overflow-hidden min-h-0">
            {/* Remote video fills the area */}
            <div className="absolute inset-0 flex items-center justify-center">
                {isWaitingForPair ? (
                    <WaitingState />
                ) : (
                    <video
                        ref={videoRef}
                        autoPlay
                        muted={false}
                        className="w-full h-full object-cover"
                    />
                )}
            </div>

            {/* Remote user label - plain text */}
            {!isWaitingForPair && (
                <div className="absolute top-4 left-4 text-[#EDEDED] text-sm font-semibold z-10">
                    Stranger
                </div>
            )}

            {/* Local video overlay at bottom-right */}
            {(myStream || isWaitingForPair || isStart) && (
                <div className="absolute bottom-4 right-4 w-60 aspect-[4/3] bg-[#0A0A0A] rounded-md border border-[#262626] overflow-hidden z-10">
                    <div className="relative w-full h-full">
                        <div className="absolute top-2 left-2 text-[#EDEDED] text-xs font-semibold z-20">
                            You
                        </div>
                        {myStream ? (
                            <video
                                ref={myVideoRef}
                                autoPlay
                                playsInline
                                muted={true}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center">
                                <div className="text-[#8F8F8F] text-sm">No camera</div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default VideoPanel;
