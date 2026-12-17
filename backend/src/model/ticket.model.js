import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["customer", "agent", "human"],
      required: true,
    },
    content: { type: String, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ticketSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
    threadId: { type: String, required: true, unique: true },
    messages: { type: [messageSchema], default: [] },
    intent: {
      type: String,
      enum: ["refund", "order_status", "policy_question", "complaint", "other"],
      default: "other",
    },
    status: {
      type: String,
      enum: ["open", "pending_approval", "resolved", "escalated"],
      default: "open",
    },
    outcome: { type: String },
    pendingAction: {
      type: { type: String },
      amount: { type: Number },
    },
    approval: {
      decision: { type: String, enum: ["approved", "rejected"] },
      decidedBy: { type: String },
      decidedAt: { type: Date },
      note: { type: String },
    },
  },
  { timestamps: true }
);

export default mongoose.model("Ticket", ticketSchema);
