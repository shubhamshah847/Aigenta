import mongoose from "mongoose";

const googleTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
    //   required: true,
      unique: true
    },

    accessToken: {
      type: String,
      required: true
    },

    refreshToken: {
      type: String
    },

    expiryDate: {
      type: Date
    },

    scope: {
      type: String
    }
  },
  { timestamps: true }
);

export const GoogleTokenModel = mongoose.model(
  "GoogleToken",
  googleTokenSchema
);