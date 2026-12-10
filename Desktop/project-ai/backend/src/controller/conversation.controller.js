import Conversation from "../model/conversation.model.js";
import Message from "../model/message.model.js";

const getThreadId = (userId) => `chat-${userId}-bot`;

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
        const threadId = getThreadId(userId);
        const conversation = await Conversation.findOneAndUpdate(
            { userId, threadId },
            {
                $setOnInsert: {
                    userId,
                    threadId,
                    title
                }
            },
            {
                upsert: true,
                new: true,
                setDefaultsOnInsert: true
            }
        );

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
        const conversation = await Conversation.findOne({
            threadId: req.params.threadId,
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
            message: error.message
        });
    }
};

export const getConversationMessages = async (req, res) => {
    try {
        const userId = req.user._id;
        const { threadId } = req.params;
        const conversation = await Conversation.findOne({
            userId,
            threadId
        });

        if (!conversation) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }

        const messages = await Message.find({
            userId,
            threadId
        }).sort({ createdAt: 1 });

        return res.status(200).json({
            conversation,
            messages
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};


// UPDATE conversation title
export const updateConversation = async (req, res) => {
    try {
        const { title } = req.body;

        const conversation = await Conversation.findOneAndUpdate(
            {
                threadId: req.params.threadId,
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
            message: error.message
        });
    }
};


// DELETE conversation
export const deleteConversation = async (req, res) => {
    try {
        const userId = req.user._id;
        const { threadId } = req.params;
        const conversation = await Conversation.findOneAndDelete({
            threadId,
            userId
        });

        if (!conversation) {
            return res.status(404).json({
                message: "Conversation not found"
            });
        }

        await Message.deleteMany({ userId, threadId });

        return res.status(200).json({
            message: "Conversation deleted"
        });

    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};
