import type { ChangeEvent, FormEvent, RefObject } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import type { Message } from '../../types/room';

interface ChatPanelProps {
    messages: Message[];
    message: string;
    isStart: boolean;
    messagesEndRef: RefObject<HTMLDivElement>;
    onInputChange: (e: ChangeEvent<HTMLInputElement>) => void;
    onSendMessage: (e: FormEvent<HTMLFormElement>) => void;
    onScrollToBottom: () => void;
}

function ChatPanel({
    messages,
    message,
    isStart,
    messagesEndRef,
    onInputChange,
    onSendMessage,
    onScrollToBottom,
}: ChatPanelProps) {
    return (
        <div className="bg-zinc-900/50 rounded-lg border border-zinc-800 overflow-hidden flex-col flex-1 min-h-0 hidden lg:flex">
            <div className="px-3 py-2 border-b border-zinc-800 bg-zinc-900/50 flex-shrink-0">
                <h3 className="text-sm font-medium text-zinc-300">Chat</h3>
            </div>

            <div className="flex-1 overflow-hidden relative" style={{ minHeight: 0 }}>
                <div
                    className="absolute inset-0 overflow-y-auto p-2 sm:p-3 lg:p-4"
                    style={{
                        scrollbarWidth: 'thin',
                        scrollbarColor: '#3f3f46 transparent',
                    }}
                >
                    <div className="space-y-2 lg:space-y-3 pb-4">
                        {messages.map((msg, index) => (
                            <div
                                key={index}
                                className={`flex flex-col ${
                                    msg.sender === 'user' ? 'items-end' : 'items-start'
                                } animate-in slide-in-from-bottom-2 duration-200`}
                            >
                                <div
                                    className={`p-2 sm:p-2.5 lg:p-3 rounded-lg max-w-[85%] lg:max-w-[80%] break-words text-xs sm:text-sm lg:text-base ${
                                        msg.sender === 'user'
                                            ? 'bg-[#00E8FF] text-white rounded-tr-none shadow-lg'
                                            : 'bg-zinc-800 text-white rounded-tl-none shadow-lg border border-zinc-700'
                                    }`}
                                >
                                    {msg.text}
                                </div>
                                <span className="text-xs text-zinc-500 mt-1 px-1">{msg.time}</span>
                            </div>
                        ))}
                        <div ref={messagesEndRef} />
                    </div>
                </div>

                <button
                    onClick={onScrollToBottom}
                    className="absolute bottom-4 right-4 bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white p-2 rounded-full shadow-lg opacity-0 hover:opacity-100 transition-opacity duration-200 lg:opacity-100"
                >
                    <ChevronDown className="h-4 w-4" />
                </button>
            </div>

            <form
                onSubmit={onSendMessage}
                className="p-2 sm:p-3 lg:p-4 border-t border-zinc-800 bg-zinc-900/50 flex-shrink-0"
            >
                <div className="flex space-x-2">
                    <Input
                        value={message}
                        onChange={onInputChange}
                        placeholder="Type a message..."
                        className={`bg-zinc-800 border-zinc-700 text-white text-xs sm:text-sm lg:text-base placeholder:text-zinc-500 h-8 sm:h-9 lg:h-10 focus:ring-2 focus:ring-[#00E8FF]/50 ${
                            !isStart ? 'cursor-not-allowed opacity-50' : ''
                        }`}
                        disabled={!isStart}
                    />
                    <Button
                        type="submit"
                        className={`bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white px-3 sm:px-4 lg:px-6 text-xs sm:text-sm lg:text-base font-medium min-w-[50px] sm:min-w-[60px] lg:min-w-[70px] h-8 sm:h-9 lg:h-10 shrink-0 transition-all duration-200 ${
                            !isStart ? 'cursor-not-allowed opacity-50' : ''
                        }`}
                        disabled={!isStart}
                    >
                        Send
                    </Button>
                </div>
            </form>
        </div>
    );
}

export default ChatPanel;
