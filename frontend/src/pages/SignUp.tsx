import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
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
        <div className="min-h-screen bg-[#000000] flex flex-col items-center justify-center p-4">
            <div className="w-full max-w-md">
                <div className="mb-8 text-center">
                    <span className="text-2xl font-semibold text-[#EDEDED]">KTIN</span>
                </div>

                <div className="space-y-6">
                    <h2 className="text-2xl font-semibold text-[#EDEDED] text-center">
                        Sign up
                    </h2>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="name" className="text-[#EDEDED]">
                                Full Name
                            </Label>
                            <Input
                                id="name"
                                type="text"
                                placeholder="Enter your full name"
                                value={name}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                                className="bg-[#0A0A0A] border-[#262626] text-[#EDEDED] rounded-md min-h-[44px] focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="email" className="text-[#EDEDED]">
                                Email
                            </Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="Enter your email"
                                value={email}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                                className="bg-[#0A0A0A] border-[#262626] text-[#EDEDED] rounded-md min-h-[44px] focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="password" className="text-[#EDEDED]">
                                Password
                            </Label>
                            <div className="relative">
                                <Input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Create a password"
                                    value={password}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                                    className="bg-[#0A0A0A] border-[#262626] text-[#EDEDED] rounded-md pr-10 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-[#EDEDED]"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8F8F8F] hover:text-[#EDEDED] transition-colors min-h-[44px] flex items-center focus:outline-none focus:ring-2 focus:ring-[#EDEDED] rounded"
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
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
                            className="w-full bg-[#FFFFFF] text-[#000000] hover:bg-[#EDEDED] rounded-md min-h-[44px] flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#EDEDED] focus:ring-offset-2 focus:ring-offset-black"
                            disabled={loading}
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Signing up...
                                </>
                            ) : (
                                'Sign up'
                            )}
                        </Button>
                    </form>

                    <div className="text-center text-[#8F8F8F]">
                        Already have an account?{' '}
                        <button
                            className="text-[#EDEDED] hover:underline focus:outline-none focus:ring-2 focus:ring-[#EDEDED] rounded px-1"
                            onClick={() => navigate('/login')}
                        >
                            Log in
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default SignUp;
