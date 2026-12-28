function WaitingState() {
    return (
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
}

export default WaitingState;
