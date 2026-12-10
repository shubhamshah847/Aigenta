import multer from 'multer'
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import upload from '../utils/multer.js'
import { PDFParse } from "pdf-parse";
import fs from "node:fs/promises"
import { ChatGroq } from "@langchain/groq"
import embeddings from '../utils/ragPipeline.js';
import { Document } from '../db/db.js';
import { threadId } from 'node:worker_threads';



const llm = new ChatGroq({
    apiKey: process.env.GROQ_API_KEY,
    model: "openai/gpt-oss-120b",
    temperature: 0,
    maxTokens: undefined,
    maxRetries: 2,
    // other params...
})




let fileName = ''
export const uploadPdf = async (req, res) => {
    const file = req.file
    const userID = req.user._id
    const name = req.file.originalname
    fileName = name
    if (!file) {
        return res.status(400).json({ message: "file not found" })
    }
    try {
        const buffer = await fs.readFile(file.path);

        const pdfData = new PDFParse({ data: buffer });

        const result = await pdfData.getText();

        // console.log("result:", result);
        const cleanedText = result.text.replace(/\s+/g, " ").trim();
        if (!cleanedText) {
            return res.status(500).send("data is empty");
        }
        // console.log("cleanedText:", cleanedText);
        const spiltter = new RecursiveCharacterTextSplitter({
            chunkSize: 1000,
            chunkOverlap: 200
        })
        const chunks = await spiltter.createDocuments([cleanedText])

        const vectors = await embeddings.embedDocuments(
            chunks.map((doc) => doc.pageContent)
        )
        if (!vectors) {
            return res.status(500).send("something went wrong ")
        }

        const documents = chunks.map((chunk, index) => ({
            thread_id: `chat-${userID}-bot`,
            documentName: name,
            chunkIndex: index,
            text: chunk.pageContent,
            embedding: vectors[index],
            metadata: {
                source: name
            }
        }));


        const db = await Document.insertMany(documents);


        return res.status(200).json({ message: "file uploaded success fully" })

    }
    catch (err) {
        console.log("err:---", err)
        return res.status(500).send("something went wrong")
    }
}

export async function retrieveChunks(queryEmbedding, fileName, userID) {

    const results = await Document.aggregate([
        {
            $vectorSearch: {
                index: "vector_index",
                path: "embedding",
                queryVector: queryEmbedding,
                numCandidates: 100,
                limit: 5,
                filter: {
                    $and: [
                        { documentName: { $eq: fileName } },
                        { thread_id: { $eq: `chat-${userID}-bot` } }
                    ]
                }
            }
        }
    ])

    const chunk = results.map(result => result.text).join("\n");

    return chunk;
}


export const generateMessage = async (chunk, message) => {
    if (!chunk || !message) {
        return res.status(400).json({ message: "invalid message" })
    }

    const aiMsg = await llm.invoke([
        {
            role: "system",
            content: `You are a helpful AI assistant.
        Answer the user's question using the provided context.
        If the answer is not available in the context, say you don't know.
        Do not make up information.`
        },
        {
            role: "user",
            content: `
            Context:
            ${chunk}

            User Question:
            ${message}
        `
        }
    ]);
    console.log(aiMsg)
    return aiMsg.content





}

export const queryUser = async (req, res) => {
    const { message } = req.body
    const userID = req.user._id

    if (!message) {
        return res.status(400).json({ message: "invalid message" })
    }
    


     try {
        const embedding = await embeddings.embedDocuments([message])

        if (!embedding) {
            throw new Error("something went wrong")
        }

        const documentVector = await embeddings.embedDocuments(["Hello world"]);

        const queryVector = await embeddings.embedQuery("Hello world");
        const chunk = await retrieveChunks(embedding[0], fileName, userID)
        const finalAnswer = await generateMessage(chunk, message)
        return res.status(200).send(finalAnswer)

    } catch (err) {
        console.log(err)
        return res.status(500).json({ message: "something went wrong" })
    }



}