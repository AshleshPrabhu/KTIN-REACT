import dotenv from 'dotenv';

dotenv.config({ path: './.env' });

export const env = {
    PORT: process.env.PORT,
    ALLOWED_ORIGINS: ['http://localhost:5173', 'https://ktin-react.vercel.app'],
};
