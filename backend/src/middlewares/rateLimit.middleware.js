import rateLimit from 'express-rate-limit'

// limit 7 signup attempt for 15 mins
const postRate = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 7, 
    message: {
        status: 429,
        message: "Too many signup/login attempts. Please try again later.",
    },
    standardHeaders: true, 
    legacyHeaders: false, 
})

const updateRate = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 5, 
    message: {
        status: 429,
        message: "Too many update attempts. Please try again later.",
    },
    standardHeaders: true, 
    legacyHeaders: false, 
})

const fetchRate =  rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 7, 
    message: {
        status: 429,
        message: "Too many fetching attempts. Please try again later.",
    },
    standardHeaders: true, 
    legacyHeaders: false, 
})

const deleteRate = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 5, 
    message: {
        status: 429,
        message: "Too many deleting attempts. Please try again later.",
    },
    standardHeaders: true, 
    legacyHeaders: false, 
})

export {
    postRate,
    updateRate,
    fetchRate,
    deleteRate,
}