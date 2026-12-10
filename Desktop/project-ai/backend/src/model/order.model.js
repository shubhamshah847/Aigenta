import mongoose from "mongoose";

const itemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    orderNumber: { type: String, required: true, unique: true },
    items: { type: [itemSchema], default: [] },
    amount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["placed", "shipped", "delivered", "cancelled","returned"],
      default: "placed",
    },
    placedAt: { type: Date, default: Date.now },
    deliveredAt: { type: Date },
    refundStatus: {
      type: String,
      enum: ["none", "requested", "approved", "refunded", "rejected"],
      default: "none",
    },
    returnStatus: {
      type: String,
      enum: ["none", "requested", "returned"],
      default: "none"
    },
    refundedAmount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Order", orderSchema);
