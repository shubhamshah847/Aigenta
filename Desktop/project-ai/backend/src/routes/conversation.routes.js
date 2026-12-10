import { Router } from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  createConversation,
  deleteConversation,
  getConversation,
  getConversationMessages,
  getConversations,
  updateConversation
} from "../controller/conversation.controller.js";

const router = Router();

router.use(authMiddleware);
router.post("/", createConversation);
router.get("/", getConversations);
router.get("/:threadId", getConversation);
router.get("/:threadId/messages", getConversationMessages);
router.patch("/:threadId", updateConversation);
router.delete("/:threadId", deleteConversation);

export default router;
