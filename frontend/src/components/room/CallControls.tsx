import type { MouseEvent } from 'react';
import { Pause, Play, SkipForward, X } from 'lucide-react';
import { Button } from '../../../components/ui/button';

interface CallControlsProps {
    isStart: boolean;
    isWaitingForPair: boolean;
    onStartStop: (e: MouseEvent<HTMLButtonElement>) => void;
    onSkip: (e: MouseEvent<HTMLButtonElement>) => void;
}

function CallControls({ isStart, isWaitingForPair, onStartStop, onSkip }: CallControlsProps) {
    return (
        <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden flex-shrink-0 h-[60px] sm:h-[70px] lg:h-[80px]">
            <div className="flex items-center justify-center space-x-3 sm:space-x-4 lg:space-x-6 h-full px-3 sm:px-4 lg:px-6">
                <Button
                    className={`relative group h-10 sm:h-11 lg:h-12 px-3 sm:px-4 lg:px-6 overflow-hidden transition-all duration-300 ${
                        isWaitingForPair
                            ? 'bg-red-500 hover:bg-red-600'
                            : isStart
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-[#00E8FF] hover:bg-[#00E8FF]/80'
                    } text-white rounded-full min-w-[70px] sm:min-w-[90px] lg:min-w-[120px] flex-shrink-0`}
                    onClick={onStartStop}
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

                <Button
                    className={`relative group h-10 sm:h-11 lg:h-12 px-3 sm:px-4 lg:px-6 bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white rounded-full overflow-hidden min-w-[70px] sm:min-w-[90px] lg:min-w-[120px] flex-shrink-0 transition-all duration-300 ${
                        !isStart ? 'cursor-not-allowed opacity-50' : ''
                    }`}
                    onClick={onSkip}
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
    );
}

export default CallControls;
