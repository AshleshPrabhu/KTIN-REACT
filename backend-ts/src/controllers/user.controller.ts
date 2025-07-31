
import { PrismaClient } from '@prisma/client';
import bcryptjs from 'bcryptjs';
import { Request, Response } from 'express';
import jwt from "jsonwebtoken"

// Extend Request interface to include user property
declare global {
    namespace Express {
        interface Request {
            user?: any;
        }
    }
}

const prisma = new PrismaClient();
// const emailRegex = /^[a-zA-Z0-9._%+-]+\.?\d{3}[a-zA-Z]+\d{3}@nitk\.edu\.in$/;
const userSignUp = async(req:Request,res:Response)=>{
    try {
        const { name, password, email } = await req.body
        if([name, email,password].some((field)=> field?.trim() === "")){
            return res
                .status(400)
                .json({ 
                    message: "Please fill all the fields" ,
                    success:false
                });
        }
        // validate email
        // if (!emailRegex.test(email)) {
        //     return res
        //         .status(400)
        //         .json({ 
        //             message: "Invalid email format" ,
        //             success:false
        //         });
        // }

        //check for existing user with email
        const existingUser = await prisma.user.findUnique({
            where: { email },
        });
        if (existingUser) {
            return res
                .status(400)
                .json({ 
                    message: "User with the given email already exists" ,
                    success:false
                });
        }

        const salt = await bcryptjs.genSalt(10);
        const hashedPassword = await bcryptjs.hash(password, salt);

        const newUser = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword,
            },
        });

        console.log(newUser);
        if(!newUser){
            return res
                .status(400)
                .json({ 
                    message: "Failed to create user" ,
                    success:false
                });
        }
        return res
            .status(200)
            .json({
                message: "User created successfully",
                success:true,
                newUser
            })
    
    } catch (error: any) {
        console.log("user signup error",error)
        return res
            .status(500)
            .json({
                message: "Error signing up user",
                error: error?.message || "",
                success:false
            })
            
    }
}

const userLogin = async (req:Request, res:Response) => {
    try {
        const { email, password } = req.body;

        // Check if email and password are provided
        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required.",
                success: false,
            });
        }

        // Find the user by email
        const user = await prisma.user.findUnique({
            where: { email },
        });

        if (!user) {
            return res.status(404).json({
                message: "User with the given email is not registered.",
                success: false,
            });
        }

        // Verify the password
        const validPassword = await bcryptjs.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({
                message: "Incorrect password.",
                success: false,
            });
        }

        // Generate JWT token
        const tokenData = {
            id: user.id,
            username: user.name,
            email: user.email,
        };
        const token = jwt.sign(tokenData, process.env.TOKEN_SECRET!, { expiresIn: "1d" });

        // Set cookie options
        const cookieOptions = {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production", 
            sameSite: "strict" as const, 
            maxAge: 24 * 60 * 60 * 1000, // 1 day
        };

        // Remove sensitive fields (like password) before sending the user object
        const { password: _, ...userWithoutPassword } = user;
        // Send response with token in cookie
        return res
            .status(200)
            .cookie("token", token, cookieOptions)
            .json({
                user: userWithoutPassword,
                token,
                message: "User logged in successfully.",
                success: true,
            });
    } catch (error: any) {
        console.error("User login error:", error?.message || "Unknown error");
        return res.status(500).json({
            message: "An error occurred while logging in. Please try again later.",
            success: false,
        });
    }
};


const userLogout=async(req:Request,res:Response)=>{
    try {
        const options = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production', // Only set `secure` when in production
            sameSite: 'strict' as const, 
        };
        return res
        .status(200)
        .clearCookie("token", options)
        .json({
            message:"user loged out successfully",
            success:true
        })
    } catch (error) {
        console.log("logout user error",error)
        return res
            .status(500)
            .json({
                message:"failed to logout user",
                success:false
            })
    }
}

const getCurrentUser=async(req:Request, res:Response)=>{
    try {
        return res.status(201).json({
            user: req.user,
            success: true
        });
    } catch (error) {
        console.error('Error verifying token:', error);
        return res.status(500).json({
            error: 'Internal server error',
            success: false
        });
    }
}


export {
    userSignUp,
    userLogin,
    userLogout,
    getCurrentUser,
}
