import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { User } from '../types/room';

const BACKEND_URL = 'https://ktin-react.onrender.com';

interface CurrentUserResponse {
    success: boolean;
    user: User;
}

export function useCurrentUser() {
    const navigate = useNavigate();
    const [user, setUser] = useState<User | null>(null);

    const getCurrentUser = useCallback(async (): Promise<User | null> => {
        try {
            const response = await axios.get<CurrentUserResponse>(
                `${BACKEND_URL}/api/v1/users/get`,
                {
                    withCredentials: true,
                }
            );

            if (!response.data.success) {
                toast.error('Please log in again');
                navigate('/login');
                return null;
            }
            return response.data.user;
        } catch {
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
