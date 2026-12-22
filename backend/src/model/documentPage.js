
import mongoose from "mongoose";

const documentPageSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true,
    },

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

    pageNumber: {
      type: Number,
      required: true,
    },

    extractedText: {
      type: String,
      default: "",
    },

    contentType: [{
      type: String,
      enum: ["text", "image", "table", "scanned"],
    }],

    analysis: {
      hasText: Boolean,
      hasImages: Boolean,
      hasPotentialTable: Boolean,
      isScannedCandidate: Boolean,
      needsVision: Boolean,
    },

    imageRefs: [{
      type: String,
    }],

    extractionStatus: {
      type: String,
      enum: ["pending", "completed", "failed"],
      default: "pending",
    },
  },
  { timestamps: true }
);

documentPageSchema.index(
  { documentId: 1, pageNumber: 1 },
  { unique: true }
);

export default mongoose.model("DocumentPage", documentPageSchema);
