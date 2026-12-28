import type { MutableRefObject } from 'react';
import { ChevronDown, ChevronUp, VideoIcon } from 'lucide-react';
import ConnectionStatus from './ConnectionStatus';
import WaitingState from './WaitingState';

interface RemoteVideoPanelProps {
    variant: 'remote';
    videoRef: MutableRefObject<HTMLVideoElement | null>;
    isWaitingForPair: boolean;
}

interface LocalVideoPanelProps {
    variant: 'local';
    videoRef: MutableRefObject<HTMLVideoElement | null>;
    stream: MediaStream | null;
    isExpanded: boolean;
    onToggleExpand: () => void;
}

type VideoPanelProps = RemoteVideoPanelProps | LocalVideoPanelProps;

function VideoExpandButton({ isExpanded, onClick }: { isExpanded: boolean; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className="absolute top-2 right-2 z-20 bg-black/50 hover:bg-black/70 text-white p-1.5 rounded-full transition-all duration-200"
            title={isExpanded ? 'Collapse video' : 'Expand video'}
        >
            {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
    );
}

function VideoPanel(props: VideoPanelProps) {
    if (props.variant === 'remote') {
        return (
            <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative flex-1 min-h-[250px] max-h-[calc(100vh-140px)] lg:h-[calc(100vh-140px)]">
                <ConnectionStatus label="Remote User" size="default" />
                <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                    {props.isWaitingForPair ? (
                        <WaitingState />
                    ) : (
                        <video
                            ref={props.videoRef}
                            autoPlay
                            muted={false}
                            className="w-full h-full object-cover"
                        />
                    )}
                </div>
            </div>
        );
    }

    return (
        <div
            className={`bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden relative flex-shrink-0 transition-all duration-300 ${
                props.isExpanded
                    ? 'h-[250px] sm:h-[300px] lg:h-[350px]'
                    : 'h-[120px] sm:h-[140px] lg:h-[200px]'
            }`}
        >
            <ConnectionStatus label="You" size="compact" />
            <VideoExpandButton isExpanded={props.isExpanded} onClick={props.onToggleExpand} />
            <div className="w-full h-full bg-zinc-800 mobile-video-container video-container-desktop scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
                <div className="min-h-full flex items-center justify-center">
                    {props.stream ? (
                        <video
                            ref={props.videoRef}
                            autoPlay
                            playsInline
                            muted={true}
                            className="w-full h-auto min-h-full object-cover touch-manipulation"
                            style={{
                                minHeight: '100%',
                                WebkitOverflowScrolling: 'touch',
                                cursor: 'grab',
                            }}
                            onMouseDown={(e) => {
                                e.currentTarget.style.cursor = 'grabbing';
                            }}
                            onMouseUp={(e) => {
                                e.currentTarget.style.cursor = 'grab';
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.cursor = 'grab';
                            }}
                        />
                    ) : (
                        <VideoIcon className="h-6 w-6 sm:h-8 sm:w-8 lg:h-24 lg:w-24 text-zinc-700" />
                    )}
                </div>
            </div>
        </div>
    );
}

export default VideoPanel;
