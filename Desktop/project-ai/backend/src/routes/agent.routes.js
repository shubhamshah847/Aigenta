import { Router } from "express";

const router = Router()

router.post('/user/register',authController.userRegister)
router.post('/user/login',authController.userLogin)

export default router;