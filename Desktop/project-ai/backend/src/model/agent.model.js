
import mongoose from "mongoose";

const agentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required:true
    },

    agentName: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      default: ""
    },

    // provider: {
    //   type: String,
    //   enum: ["openai", "google", "groq"],
    //   required: true
    // },

    // model: {
    //   type: String,
    //   required: true
    // },

     userInstructions: {
        type: String,
        default: "Complete tasks accurately and follow my preferences.",
        maxlength: 400
    },
    isActive: {
      type: Boolean,
      default: true
    },
    version: {
      type: Number,
      default: 1
    }
  },
  {
    timestamps: true
  }
);

const Agent = mongoose.model("Agent", agentSchema);

export default Agent;
