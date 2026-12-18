import mongoose from "mongoose";

const sessionSchema = mongoose.Schema({
    userID: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
        required: [true, "Account must be associated with a user"],
        index: true
    },
    refreshTokenHash: {
        type: String,
        required: [true, "refresh token hash is required"]
    },
    ip: {
        type: String,
        required: [true, "ip is required"]
    },
    userAgent: {
        type: String,
        required: [true, "Agent is required"]
    },
    revoke: {
        type: Boolean,
        required: [true, "revoke value is required"]
    }
}, { timestamps: true })

sessionSchema.pre("save", async () => {
    if (!this.isModified('refreshTokenHash')) {
        return
    }
    const refreshToken_Hash = await bcrypt.hash(this.refreshTokenHash, 10)
    this.refreshTokenHash = refreshToken_Hash;
})
sessionSchema.methods.compareRefresh = async function (refreshToken) {
    return await bcrypt.compare(password, this.refreshToken)
}

const sessionModel = mongoose.model("session", sessionSchema)


export default sessionSchema;