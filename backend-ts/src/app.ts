import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors'
const app = express();

// for cors 
app.use(cors({
    origin: ['https://ktin-react.vercel.app', 'http://localhost:5173']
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