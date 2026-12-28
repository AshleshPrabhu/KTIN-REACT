import axios from 'axios';
import { Button } from '../../components/ui/button';
import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

function Home() {
    const navigate = useNavigate();
    const getCurrentUser = useCallback(async () => {
        try {
            const backendUrl = 'https://ktin-react.onrender.com';
            const user = await axios.get(`${backendUrl}/api/v1/users/get`, {
                withCredentials: true,
            });
            if (user.data.success) {
                navigate('/home');
            }
        } catch {
            // User is not authenticated yet.
        }
    }, [navigate]);

    useEffect(() => {
        getCurrentUser();
    }, [getCurrentUser]);

    return (
        <div className="min-h-screen bg-[#000000] flex flex-col">
            <header className="border-b border-[#262626] px-6 py-4">
                <div className="max-w-7xl mx-auto flex items-center justify-between">
                    <span className="text-xl font-semibold text-[#EDEDED]">KTIN</span>
                    <div className="flex items-center gap-4">
                        <button
                            className="text-[#EDEDED] hover:text-white transition-colors min-h-[44px] px-4 focus:outline-none focus:ring-2 focus:ring-[#EDEDED] focus:ring-offset-2 focus:ring-offset-black rounded-md"
                            onClick={() => navigate('/login')}
                            aria-label="Log in"
                        >
                            Log in
                        </button>
                        <Button
                            className="bg-[#FFFFFF] text-[#000000] hover:bg-[#EDEDED] rounded-md px-4 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-[#EDEDED] focus:ring-offset-2 focus:ring-offset-black"
                            onClick={() => navigate('signup')}
                        >
                            Sign up
                        </Button>
                    </div>
                </div>
            </header>

            <main className="flex-1 flex items-center justify-center px-6">
                <div className="max-w-2xl mx-auto text-center">
                    <h1 className="text-5xl font-semibold text-[#EDEDED] mb-4">
                        Meet someone new on video.
                    </h1>
                    <p className="text-lg text-[#8F8F8F] mb-8">
                        Press start, get paired, and talk. Skip whenever you like.
                    </p>
                    <Button
                        className="bg-[#FFFFFF] text-[#000000] hover:bg-[#EDEDED] rounded-md px-8 min-h-[44px] text-base font-medium focus:outline-none focus:ring-2 focus:ring-[#EDEDED] focus:ring-offset-2 focus:ring-offset-black"
                        onClick={() => navigate('/login')}
                    >
                        Start chatting
                    </Button>
                </div>
            </main>
        </div>
    );
}

export default Home;
