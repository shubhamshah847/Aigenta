import mongoose from "mongoose"

export const connectedToDb = async() =>{
    try{
    await mongoose.connect(process.env.MONGO_URI)
    console.log("db connected")
    }
    catch(err){
        throw new Error("db is not connected")
    }
}

const documentSchema = new mongoose.Schema({
    thread_id:{
        type:String,
        required:true,
    },
    documentName: {
        type: String,
        required: true
    },

    chunkIndex: {
        type: Number,
        required: true
    },

    text: {
        type: String,
        required: true
    },

    embedding: {
        type: [Number],
        required: true
    },

    metadata: {
        source: String,
        page: Number
    }
}, {
    timestamps: true
});

export const documentModel = mongoose.model('Document2', documentSchema);

