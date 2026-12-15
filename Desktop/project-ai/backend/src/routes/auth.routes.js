import { Router } from "express";
import * as authController from '../controller/auth.controller.js'
import authMiddleware from "../middleware/auth.middleware.js";
const router = Router()

router.post('/user/register',authController.userRegister)
router.post('/user/login',authController.userLogin)
router.post('/user/logout', authController.userLogout)
router.get('/session', authMiddleware, (req, res) => {
    const userId = req.user._id;
    res.status(200).json({
        userId,
        threadId: `chat-${userId}-bot`
    });
});

export default router;