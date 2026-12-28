import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Eye, EyeOff, Loader2, VideoIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

function SignUp() {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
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
    const handleSubmit = async (e: React.FormEvent) => {
        try {
            e.preventDefault();
            const trimmedName = name.trim();
            const normalizedEmail = email.trim().toLowerCase();
            if (!trimmedName) {
                toast.error('name is required');
                return;
            }
            if (!normalizedEmail) {
                toast.error('email is required');
                return;
            }
            if (!password) {
                toast.error('password is required');
                return;
            }
            setLoading(true);
            const backendUrl = 'https://ktin-react.onrender.com';
            const response = await axios.post(
                `${backendUrl}/api/v1/users/signup`,
                {
                    name: trimmedName,
                    email: normalizedEmail,
                    password,
                },
                {
                    withCredentials: true,
                }
            );
            if (!response.data.success) {
                toast.error(response.data.message || 'failed to signup');
                setLoading(false);
                return;
            }
            toast.success('signup successfull');
            navigate('/login');
        } catch {
            toast.error('failed to signup');
        } finally {
            setLoading(false);
        }
    };
    return (
        <div className="min-h-screen bg-gradient-to-b from-black to-zinc-900 flex flex-col items-center justify-center p-4">
            <div className="w-full max-w-md">
                <div className="flex items-center justify-center mb-8">
                    <VideoIcon className="h-8 w-8 text-[#00E8FF]" />
                    <span className="ml-2 text-xl font-bold text-white">KTIN</span>
                </div>

                <div className="bg-zinc-900/50 p-8 rounded-lg border border-zinc-800 backdrop-blur-sm">
                    <h2 className="text-2xl font-bold text-white mb-6 text-center">
                        Create Account
                    </h2>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="name" className="text-white">
                                Full Name
                            </Label>
                            <Input
                                id="name"
                                type="text"
                                placeholder="Enter your full name"
                                value={name}
                                onChange={(e: any) => setName(e.target.value)}
                                className="bg-zinc-800 border-zinc-700 text-white"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="email" className="text-white">
                                Email
                            </Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="Enter your email"
                                value={email}
                                onChange={(e: any) => setEmail(e.target.value)}
                                className="bg-zinc-800 border-zinc-700 text-white"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="password" className="text-white">
                                Password
                            </Label>
                            <div className="relative">
                                <Input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Create a password"
                                    value={password}
                                    onChange={(e: any) => setPassword(e.target.value)}
                                    className="bg-zinc-800 border-zinc-700 text-white pr-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white transition-colors"
                                >
                                    {showPassword ? (
                                        <EyeOff className="h-5 w-5" />
                                    ) : (
                                        <Eye className="h-5 w-5" />
                                    )}
                                </button>
                            </div>
                        </div>

                        <Button
                            type="submit"
                            className="w-full bg-[#00E8FF] hover:bg-[#00E8FF]/80 text-white flex"
                            disabled={loading}
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Sign up...
                                </>
                            ) : (
                                'Sign up'
                            )}
                        </Button>
                    </form>

                    <div className="mt-6 text-center text-zinc-400">
                        Already have an account?{' '}
                        <Button
                            className="text-[#00E8FF] hover:text-[#00E8FF]/80"
                            onClick={() => navigate('/login')}
                        >
                            Login
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default SignUp;
