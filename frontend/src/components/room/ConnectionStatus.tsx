interface ConnectionStatusProps {
    label: string;
    size?: 'default' | 'compact';
}

function ConnectionStatus({ label, size = 'default' }: ConnectionStatusProps) {
    const positionClasses = size === 'compact' ? 'top-2 left-2 px-2 py-1' : 'top-3 left-3 px-3 py-1';

    return (
        <div
            className={`absolute ${positionClasses} bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-xs font-medium rounded-full z-10`}
        >
            {label}
        </div>
    );
}

export default ConnectionStatus;
