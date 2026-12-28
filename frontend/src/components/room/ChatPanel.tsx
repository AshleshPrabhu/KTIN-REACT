import type { ChangeEvent, FormEvent, RefObject } from 'react';
import { ChevronDown } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import type { Message } from '../../types/room';
import { useState, useEffect, useRef } from 'react';

interface ChatPanelProps {
    messages: Message[];
    message: string;
    isStart: boolean;
    isWaitingForPair: boolean;
    messagesEndRef: RefObject<HTMLDivElement>;
    onInputChange: (e: ChangeEvent<HTMLInputElement>) => void;
    onSendMessage: (e: FormEvent<HTMLFormElement>) => void;
    onScrollToBottom: () => void;
}

function ChatPanel({
    messages,
    message,
    isStart,
    isWaitingForPair,
    messagesEndRef,
    onInputChange,
    onSendMessage,
    onScrollToBottom,
}: ChatPanelProps) {
    const [showScrollButton, setShowScrollButton] = useState(false);
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const container = scrollContainerRef.current;
        if (!container) return;

        const handleScroll = () => {
            const { scrollTop, scrollHeight, clientHeight } = container;
            const isScrolledUp = scrollHeight - scrollTop - clientHeight > 100;
            setShowScrollButton(isScrolledUp);
        };

        container.addEventListener('scroll', handleScroll);
        return () => container.removeEventListener('scroll', handleScroll);
    }, []);

    const emptyMessage = isWaitingForPair
        ? 'Messages appear here once you\'re connected.'
        : isStart
        ? 'Say hi.'
        : 'Messages appear here once you\'re connected.';

    return (
        <div className="h-full flex flex-col bg-[#0A0A0A] border border-[#262626] rounded-lg overflow-hidden min-h-0">
            <div className="px-4 py-3 border-b border-[#262626] flex-shrink-0">
                <h3 className="text-sm font-semibold text-[#EDEDED]">Chat</h3>
            </div>

            <div className="flex-1 overflow-hidden relative min-h-0">
                <div
                    ref={scrollContainerRef}
                    className="absolute inset-0 overflow-y-auto p-4 flex flex-col-reverse"
                    style={{
                        scrollbarWidth: 'thin',
                        scrollbarColor: '#262626 transparent',
                    }}
                >
                    <div ref={messagesEndRef} />
                    {messages.length === 0 ? (
                        <div className="flex items-center justify-center flex-1">
                            <p className="text-[#8F8F8F] text-sm">{emptyMessage}</p>
                        </div>
                    ) : (
                        <div className="space-y-3 flex flex-col-reverse">
                            {[...messages].reverse().map((msg, index) => (
                                <div
                                    key={messages.length - 1 - index}
                                    className={`flex flex-col ${
                                        msg.sender === 'user' ? 'items-end' : 'items-start'
                                    }`}
                                >
                                    <div
                                        className={`px-3 py-2 rounded-lg max-w-[85%] break-words text-sm ${
                                            msg.sender === 'user'
                                                ? 'bg-[#FFFFFF] text-[#000000]'
                                                : 'bg-[#1A1A1A] text-[#EDEDED]'
                                        }`}
                                    >
                                        {msg.text}
                                    </div>
                                    <span className="text-xs text-[#8F8F8F] mt-1">{msg.time}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {showScrollButton && (
                    <button
                        onClick={onScrollToBottom}
                        className="absolute bottom-4 right-4 bg-[#FFFFFF] text-[#000000] p-2 rounded-full min-h-[44px] min-w-[44px] flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                        aria-label="Scroll to bottom"
                    >
                        <ChevronDown className="h-5 w-5" />
                    </button>
                )}
            </div>

            <form
                onSubmit={onSendMessage}
                className="p-4 border-t border-[#262626] flex-shrink-0"
            >
                <div className="flex gap-2">
                    <Input
                        value={message}
                        onChange={onInputChange}
                        placeholder="Type a message..."
                        className={`bg-[#000000] border-[#262626] text-[#EDEDED] rounded-md flex-1 min-h-[44px] placeholder:text-[#8F8F8F] focus:outline-none focus:ring-2 focus:ring-[#EDEDED] ${
                            !isStart ? 'cursor-not-allowed opacity-50' : ''
                        }`}
                        disabled={!isStart}
                    />
                    <button
                        type="submit"
                        className={`bg-[#FFFFFF] text-[#000000] hover:bg-[#EDEDED] rounded-md px-6 min-h-[44px] font-medium flex-shrink-0 focus:outline-none focus:ring-2 focus:ring-[#EDEDED] ${
                            !isStart ? 'cursor-not-allowed opacity-50' : ''
                        }`}
                        disabled={!isStart}
                    >
                        Send
                    </button>
                </div>
            </form>
        </div>
    );
}

export default ChatPanel;
