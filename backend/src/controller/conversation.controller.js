import Conversation from "../model/conversation.model.js";
import Message from "../model/message.model.js";
import mongoose from "mongoose";
import { ensureConversationStorage } from "../utils/conversationStorage.js";

const isValidConversationId = (id) => mongoose.isValidObjectId(id);

export const createConversation = async (req, res) => {
    const userId = req.user._id;
    const title = typeof req.body.title === "string"
        ? req.body.title.trim()
        : "New Chat";

    if (title.length > 100) {
        return res.status(400).json({
            message: "Title cannot exceed 100 characters"
        });
    }

    try {
        await ensureConversationStorage();
        const conversation = await Conversation.create({
            userId,
            threadId: `chat-${userId}-bot`,
            title: title || "New Chat"
        });

        return res.status(201).json({
            message: "Conversation created",
            conversation
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};
// READ all conversations of logged-in user
export const getConversations = async (req, res) => {
    try {
        await ensureConversationStorage();
        const conversations = await Conversation.find({
            userId: req.user._id
        }).sort({ updatedAt: -1 });

        return res.status(200).json({
            conversations
        });

    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};
// READ one conversation
export const getConversation = async (req, res) => {
    try {
        await ensureConversationStorage();
        if (!isValidConversationId(req.params.conversationId)) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }
        const conversation = await Conversation.findOne({
            _id: req.params.conversationId,
            userId: req.user._id
        });

        if (!conversation) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }

        return res.status(200).json({
            conversation
        });

    } catch (error) {
        return res.status(500).json({
            message: "something went wrong"|| error.message
        });
    }
};
export const getConversationMessages = async (req, res) => {
    try {
        await ensureConversationStorage();
        const userId = req.user._id;
        const { conversationId } = req.params;
        if (!isValidConversationId(conversationId)) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }
        const conversation = await Conversation.findOne({
            userId,
            _id: conversationId
        });

        if (!conversation) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }

        const messages = await Message.find({
            userId,
            conversationId: conversation._id
        }).sort({ createdAt: 1 });

        return res.status(200).json({
            conversation,
            messages
        });
    } catch (error) {
        return res.status(500).json({
            message:"something went wrong"|| error.message
        });
    }
};
// UPDATE conversation title
export const updateConversation = async (req, res) => {
    try {
        await ensureConversationStorage();
        if (!isValidConversationId(req.params.conversationId)) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }
        const title = typeof req.body.title === "string"
            ? req.body.title.trim()
            : "";

        if (!title || title.length > 100) {
            return res.status(400).json({
                message: "Title must be between 1 and 100 characters"
            });
        }

        const conversation = await Conversation.findOneAndUpdate(
            {
                _id: req.params.conversationId,
                userId: req.user._id
            },
            {
                $set: { title }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!conversation) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }

        return res.status(200).json({
            message: "Conversation updated",
            conversation
        });

    } catch (error) {
        return res.status(500).json({
            message:"something went wrong"|| error.message
        });
    }
};
// DELETE conversation
export const deleteConversation = async (req, res) => {
    try {
        await ensureConversationStorage();
        const userId = req.user._id;
        const { conversationId } = req.params;
        if (!isValidConversationId(conversationId)) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }
        const conversation = await Conversation.findOneAndDelete({
            _id: conversationId,
            userId
        });

        if (!conversation) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }

        await Message.deleteMany({ userId, conversationId: conversation._id });

        return res.status(200).json({
            message: "Conversation deleted"
        });

    } catch (error) {
        return res.status(500).json({
            message:"something went wrong"|| error.message
        });
    }
};