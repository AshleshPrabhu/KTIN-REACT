import {Router} from 'express'
import { verifyJWT } from '../middlewares/auth.middleware.js'
import { fetchRate,deleteRate,postRate,updateRate } from '../middlewares/rateLimit.middleware.js'
import { 
    userSignUp,
    userLogin,
    userLogout,
    getCurrentUser,
} from '../controllers/user.controller.js'

const router = Router()

router.route("/signup").post(postRate,userSignUp)
router.route("/login").post(postRate,userLogin)
router.route("/logout").get(postRate,verifyJWT,userLogout)
router.route("/get").get(verifyJWT,getCurrentUser)
export default router