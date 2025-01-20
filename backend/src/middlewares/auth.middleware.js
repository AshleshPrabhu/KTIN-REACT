import jwt from "jsonwebtoken";

export const verifyJWT = async (req, res, next) => {
    try {
        // Get the token from cookies or Authorization header
        const token = await req.header("Authorization")?.replace("Bearer ", "");
        console.log("t",token)
        // If no token is provided, return 401 Unauthorized
        if (!token) {
            return res.status(401).json({
                message: "Authentication token is missing or user is not logged in.",
                success: false,
            });
        }

        // Verify the token
        const decodedToken = jwt.verify(token, process.env.TOKEN_SECRET);
        console.log(decodedToken)
        // Attach decoded user data to the request object
        req.user = { ...decodedToken };
        next(); // Proceed to the next middleware/route handler
    } catch (error) {
        console.error("JWT verification error:", error.message);

        // Handle token verification errors
        return res.status(403).json({
            message: "Invalid or expired token. Please log in again.",
            success: false,
        });
    }
};
