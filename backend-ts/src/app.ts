import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors'
const app = express();

// Manual CORS middleware to ensure headers are set
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin,X-Requested-With,Content-Type,Accept,Authorization');
    
    // Handle preflight requests
    if (req.method === 'OPTIONS') {
        res.sendStatus(200);
    } else {
        next();
    }
});

// for cors 
app.use(cors({
    origin: true, // Allow all origins for now
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['Content-Range', 'X-Content-Range'],
    maxAge: 86400 // 24 hours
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