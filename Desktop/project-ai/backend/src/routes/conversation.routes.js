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
router.get("/:conversationId", getConversation);
router.get("/:conversationId/messages", getConversationMessages);
router.patch("/:conversationId", updateConversation);
router.delete("/:conversationId", deleteConversation);

export default router;
