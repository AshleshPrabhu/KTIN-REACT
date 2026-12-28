import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { User } from '../types/room';

const BACKEND_URL = 'https://ktin-react.onrender.com';

interface LocationState {
    token?: string;
}

interface CurrentUserResponse {
    success: boolean;
    user: User;
}

export function useCurrentUser() {
    const location = useLocation();
    const navigate = useNavigate();
    const [user, setUser] = useState<User | null>(null);

    const state = location.state as LocationState | null;
    const token = state?.token;

    useEffect(() => {
        if (token) {
            localStorage.setItem('token', token);
        }
    }, [token]);

    const getCurrentUser = useCallback(async (): Promise<User | null> => {
        try {
            const storedToken = localStorage.getItem('token');
            console.log('Making API request to:', `${BACKEND_URL}/api/v1/users/get`);

            const response = await axios.get<CurrentUserResponse>(
                `${BACKEND_URL}/api/v1/users/get`,
                {
                    headers: {
                        Authorization: `Bearer ${storedToken}`,
                    },
                    withCredentials: true,
                }
            );

            if (!response.data.success) {
                toast.error('try again');
                navigate('/login');
                return null;
            }
            return response.data.user;
        } catch (error: unknown) {
            console.error('API Error:', error);
            if (axios.isAxiosError(error)) {
                console.error('Error response:', error.response);
            }
            toast.error('Failed to get user data');
            navigate('/login');
            return null;
        }
    }, [navigate]);

    useEffect(() => {
        let isActive = true;

        getCurrentUser().then((fetchedUser) => {
            if (isActive && fetchedUser) {
                setUser(fetchedUser);
            }
        });

        return () => {
            isActive = false;
        };
    }, [getCurrentUser]);

    return { user };
}
