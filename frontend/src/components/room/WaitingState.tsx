function WaitingState() {
    return (
        <div className="flex flex-col items-center justify-center space-y-4">
            <div className="relative">
                <div className="w-12 h-12 border-4 border-[#262626] border-t-[#EDEDED] rounded-full animate-spin"></div>
            </div>
            <div className="text-center">
                <p className="text-base text-[#EDEDED] font-medium">
                    Finding someone...
                </p>
            </div>
        </div>
    );
}

export default WaitingState;
