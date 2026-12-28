import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { getDefaultMessages } from '../types/room';
import type { Message, MessageReceivePayload, RemoteUser } from '../types/room';

interface UseChatOptions {
    socket: Socket | null;
    remoteUser: RemoteUser | null;
}

export function useChat({ socket, remoteUser }: UseChatOptions) {
    const [message, setMessage] = useState('');
    const [messages, setMessages] = useState<Message[]>(() => getDefaultMessages());
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, []);

    useEffect(() => {
        scrollToBottom();
    }, [messages, scrollToBottom]);

    const handleInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        setMessage(e.target.value);
    }, []);

    const handleSendMessage = useCallback(
        (e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();

            if (message.trim()) {
                const obj: Message = {
                    text: message,
                    time: new Date().toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                    }),
                    sender: 'user',
                };
                setMessages((prevMessages) => [...prevMessages, obj]);
                setMessage('');
                socket?.emit('message:send', { message: obj, to: remoteUser?.id });
            } else {
                toast.error('Please enter a message');
            }
        },
        [message, remoteUser, socket]
    );

    const handleReceiveMessage = useCallback(({ message: incoming }: MessageReceivePayload) => {
        setMessages((prevMessages) => [
            ...prevMessages,
            { text: incoming.text, time: incoming.time, sender: 'remote' },
        ]);
    }, []);

    useEffect(() => {
        if (!socket) return;

        socket.on('message:receive', handleReceiveMessage);

        return () => {
            socket.off('message:receive', handleReceiveMessage);
        };
    }, [socket, handleReceiveMessage]);

    const resetMessages = useCallback(() => {
        setMessages(getDefaultMessages());
    }, []);

    const clearMessages = useCallback(() => {
        setMessages([]);
    }, []);

    return {
        message,
        messages,
        messagesEndRef,
        handleInputChange,
        handleSendMessage,
        resetMessages,
        clearMessages,
        scrollToBottom,
    };
}
