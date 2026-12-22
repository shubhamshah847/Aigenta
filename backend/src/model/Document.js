
import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    threadId: {
      type: String,
      required: true,
      index: true,
    },

    documentName: {
      type: String,
      required: true,
    },

    totalPages: {
      type: Number,
      default: 0,
    },

    processingStatus: {
      type: String,
      enum: ["pending", "processing", "completed", "failed"],
      default: "pending",
    },

    processingError: String,

    contentSummary: {
      totalTextPages: { type: Number, default: 0 },
      imagePages: { type: Number, default: 0 },
      tablePages: { type: Number, default: 0 },
      scannedPages: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

documentSchema.index({ userId: 1, threadId: 1 });

export default mongoose.model("Document", documentSchema);
