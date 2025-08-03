import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors'
const app = express();

// for cors 
const allowedOrigins = [
    'http://localhost:5173',
    'https://ktin-react.vercel.app',
    'https://vercel.com/ashlesh-prabhus-projects/ktin-react/9AYezZu5ymXRCCCE16x7iraAbNrW'
];

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps or curl requests)
        if (!origin) return callback(null, true);
        
        // Allow if origin is in allowedOrigins
        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        
        // Allow any vercel.app subdomain
        if (origin.includes('.vercel.app')) {
            return callback(null, true);
        }
        
        callback(new Error('Not allowed by CORS'));
    },
    credentials: true, // Allows cookies and other credentials
}));


// allow json data to pass in api
app.use(express.json({limit:"16kb"}))    

// parse the requests using urlencoded payload
app.use(express.urlencoded({extended:true,limit:"16kb"}))  

// store images in public folder
app.use(express.static('public')); 

// allow cookies
app.use(cookieParser()); 

import userRouter from "./routes/user.route"

app.use("/api/v1/users",userRouter)

export {app};