import axios from 'axios';
import { Button } from '../../components/ui/button';
import { VideoIcon, Users2, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
function Home() {
    const navigate = useNavigate();
    const getCurrentUser = useCallback(async () => {
        const storedToken = localStorage.getItem('token');
        const backendUrl = 'https://ktin-react.onrender.com';
        const user = await axios.get(`${backendUrl}/api/v1/users/get`, {
            headers: {
                Authorization: `Bearer ${storedToken}`,
            },
            withCredentials: true,
        });
        if (user.data.success) {
            navigate('/home');
            return;
        }
    }, [navigate]);

    useEffect(() => {
        getCurrentUser();
    }, [getCurrentUser]);

    return (
        <div className="min-h-screen bg-gradient-to-b from-black to-zinc-900">
            {/* Navigation */}
            <nav className="border-b border-zinc-800 bg-black/50 backdrop-blur-sm">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center">
                            <VideoIcon className="h-8 w-8 text-[#00E8FF]" />
                            <span className="ml-2 text-xl font-bold text-white">KTIN</span>
                        </div>
                        <div className="flex items-center space-x-4">
                            <Button
                                variant={'ghost'}
                                className="text-white hover:text-[#00E8FF] hover:bg-[#00E8FF]/10"
                                onClick={() => navigate('/login')}
                            >
                                Login
                            </Button>
                            <Button
                                variant={'ghost'}
                                className="bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white rounded-lg px-4 py-2"
                                onClick={() => navigate('signup')}
                            >
                                Sign Up
                            </Button>
                        </div>
                    </div>
                </div>
            </nav>

            {/* Hero Section */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
                <div className="text-center">
                    <h1 className="text-5xl font-bold text-white mb-6">
                        Connect <span className="text-[#00E8FF]">Instantly</span> with
                        <br />
                        Global Video Chat
                    </h1>
                    <p className="text-xl text-zinc-400 mb-8">
                        High-quality, secure video chat for everyone, anywhere in the world
                    </p>
                    <Button
                        className="bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white px-8 py-2  text-lg font-semibold rounded-lg transition-all duration-300 hover:scale-105 hover:shadow-lg hover:shadow-[#00E8FF]/25"
                        onClick={() => navigate('/login')}
                    >
                        Start Chatting Now
                    </Button>
                </div>

                {/* Features */}
                <div className="grid md:grid-cols-3 gap-8 mt-20">
                    <div className="bg-zinc-900/50 p-6 rounded-lg border border-zinc-800 backdrop-blur-sm">
                        <VideoIcon className="h-12 w-12 text-[#00E8FF] mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">Crystal Clear Video</h3>
                        <p className="text-zinc-400">
                            Experience HD video quality with minimal latency
                        </p>
                    </div>
                    <div className="bg-zinc-900/50 p-6 rounded-lg border border-zinc-800 backdrop-blur-sm">
                        <Users2 className="h-12 w-12 text-[#00E8FF] mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">Global Community</h3>
                        <p className="text-zinc-400">Connect with millions of users worldwide</p>
                    </div>
                    <div className="bg-zinc-900/50 p-6 rounded-lg border border-zinc-800 backdrop-blur-sm">
                        <ShieldCheck className="h-12 w-12 text-[#00E8FF] mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">Secure & Private</h3>
                        <p className="text-zinc-400">End-to-end encryption for your privacy</p>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Home;
