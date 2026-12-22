import mongoose from "mongoose";

const imageSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        documentId: {
            type: String,
            required: true
        },

        imageName: {
            type: String,
            required: true,
        },

        imagePath: {
            type: String,
            required: true,
        },

        pageNumber: {
            type: Number,
            default: null,
        },

        mimeType: {
            type: String,
            default: "image/png",
        },

        description: {
            type: String,
            default: null,
        },
        status: {
            type: String,
            enum: ["pending", "processing", "completed", "failed"],
            default: "pending",
        },

        error: {
            type: String,
            default: null,
        },

        processedAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

imageSchema.index({
    userId: 1,
    documentId: 1,
    status: 1,
});

export default mongoose.model("Image", imageSchema);
