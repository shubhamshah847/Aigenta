
import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true
    },

    threadId: {
      type: String,
      required: true,
      index: true
    },

    title: {
      type: String,
      default: "New Chat",
      trim: true
    },
    messageStorageVersion: {
      type: Number,
      default: 1
    }
  },
  {
    timestamps: true,
    autoIndex: false
  }
);

const Conversation = mongoose.model(
  "Conversation",
  conversationSchema
);

export default Conversation;
