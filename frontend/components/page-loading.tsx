'use client';

import { Loader2 } from 'lucide-react';

export function PageLoading() {
    return (
        <div className="min-h-screen bg-gradient-to-b from-black to-orange-300 flex items-center justify-center">
            <div className="text-center">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500 mx-auto mb-4" />
                <p className="text-white">Loading...</p>
            </div>
        </div>
    );
}
