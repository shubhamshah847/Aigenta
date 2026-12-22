import multer from 'multer'
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import upload from '../utils/multer.js'
import { PDFParse } from "pdf-parse";
import fs from "node:fs/promises"
import { ChatGroq } from "@langchain/groq"
import embeddings from '../utils/ragPipeline.js';
import { documentModel } from '../db/db.js';
import { GuardRailsInputCheck } from '../security/inputGuardRails.js';
import { InputSecurePipeline, OutputSecurePipeline } from '../security/SecurePipeline.js';
import { agentController } from '../controller/agent.controller.js'
import Conversation from '../model/conversation.model.js';
import Message from '../model/message.model.js';
import mongoose from "mongoose";
import { ensureConversationStorage } from "../utils/conversationStorage.js";
import { countTokens } from '../utils/tokenBudget.js'
import { Document } from "@langchain/core/documents";
import { getBm25Retriever, hybdridSearch } from '../utils/hybridSearch.js'

import { BM25Retriever } from "@langchain/community/retrievers/bm25";
import { Logger } from '../monitoring/logger.js'
import { randomUUID } from 'node:crypto'
import evaluationAI from '../monitoring/evals.js';
import { describeImage, uploadp } from '../../test.js';
import { StructureChunk } from '../utils/structureOutput.js';

const logger = new Logger("ragController")

const connectedToDb = async () => {
    try {
        await client.connect()
        console.log("Connected to MongoDB Atlas")
    }
    catch (err) {
        console.error("Error connecting to MongoDB Atlas:", err)
    }
}

export const llm = new ChatGroq({
    apiKey: process.env.GROQ_API_KEY,
    model: "openai/gpt-oss-120b",
    temperature: 0,
    maxTokens: undefined,
    maxRetries: 2,
    // other params...
})

const bm25Retrieve = (docs) => {
    const bm25Retriever = new BM25Retriever(docs, {
        k: 3
    })
    return bm25Retriever;
}

export const uploadPdf = async (req, res) => {
    const file = req.file
    console.log(file)
    const userID = req.user._id
    if (!file) {
        return res.status(400).json({ message: "file not found" })
    }
    const name = file.originalname
    const fileName = file.fileName
    try {
        const buffer = await fs.readFile(file.path);

        const pdfData = new PDFParse({ data: buffer });

        const result = await pdfData.getText();
        console.log("result", result)
        try {
            const imageProcessing = await uploadp(file, userID)
            console.log("imageProcessing:--", imageProcessing)
        } catch (err) {
            console.log("image processing err:---", err)
        }
        const pages = result.pages.map((page) => ({
            pageNumber: page.num,
            text: page.text.replace(/\s+/g, " ").trim()
        }))
        console.log("pages:--", pages)
        const cleanedText = result.text.replace(/\s+/g, " ").trim();
        if (!cleanedText) {
            return res.status(500).send("data is empty");
        }
        console.log("cleanedText:", cleanedText);
        const spiltter = new RecursiveCharacterTextSplitter({
            chunkSize: 1000,
            chunkOverlap: 200
        })
        const chunks = await spiltter.createDocuments([cleanedText])


        const rawChunks = chunks.map((chunk, index) => ({
            chunkID: `chunk-${index + 1}`,
            rawContext: chunk.pageContent
        }))
        const responseChunk = await llm.invoke([
            {
                role: "system",
                content: `You are a contextual chunk generator.

            For every raw chunk:
            1. Use the full description to understand its context.
            2. Add relevant context to the raw chunk.
            3. Preserve the original information.
            4. Do not invent information.
            5. Return the response strictly as valid JSON in the format: {"chunks":[{"chunkId":"chunk1","contextualizedText":"..."}]}.

            Return exactly one contextualized chunk for every input chunk.
            Preserve each chunkId.`
            },
            {
                role: "user",
                content: `
                here is the original description : -${cleanedText}
                Here is a userMessage :- 
                ${JSON.stringify(rawChunks, null, 2)}
                
                `
            },
        ])
        let parse
        try {
            parse = JSON.parse(responseChunk.content)
        } catch (error) {
            logger.warn("Contextual chunk response was invalid JSON; using raw PDF chunks", {
                fileName: name,
                errorMessage: error.message,
            })
            parse = {
                chunks: rawChunks.map(({ chunkID, rawContext }) => ({
                    chunkId: chunkID,
                    contextualizedText: rawContext
                }))
            }
        }
        const strucutredOutputChunks = StructureChunk.structure(parse.chunks).chunks
        console.log("strucutredOutputChunks:--", strucutredOutputChunks)
        const vectors = await embeddings.embedDocuments(
            strucutredOutputChunks.map((chunk) => chunk.contextualizedText)
        )
        if (!vectors || vectors.length !== strucutredOutputChunks.length) {
            throw new Error("Image embedding count does not match the chunk count");
        }

        const docs = strucutredOutputChunks.map(chunk =>
            new Document({
                pageContent: chunk.contextualizedText,
                metadata: {
                    userId: userID,
                    documentName: name,
                    thread_id: `chat-${userID}-bot`,
                }
            })
        )
        const bm25Retriever = new BM25Retriever(docs, {
            k: 3
        })
        if (!vectors || vectors.length !== strucutredOutputChunks.length) {
            throw new Error("Embedding count does not match PDF chunk count");
        }

        const documents = strucutredOutputChunks.map((chunk, index) => ({
            thread_id: `chat-${userID}-bot`,
            documentName: name,
            chunkIndex: index,
            text: chunk.contextualizedText,
            embedding: vectors[index],
            metadata: {
                source: name
            }
        }));
        await documentModel.insertMany(documents);
        return res.status(201).end()

    }
    catch (err) {
        logger.error("PDF upload failed", {
            fileName: name,
            errorName: err.name,
            errorMessage: err.message,
        })
        return res.status(500).send("something went wrong")
    }
}

export async function retrieveChunks(queryEmbedding, fileName, userID) {

    const results = await documentModel.aggregate([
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
    ]);
console.log("result from db : ---- ",results)
    const documents = results.map(result => new Document({
        pageContent: result.text,
        metadata: {
            documentName: result.documentName,
            thread_id: result.thread_id
        }
    }));
    console.log("Vector retrieval sources:", documents.map((doc) => ({
        sourceType: doc.metadata.sourceType,
        page: doc.metadata.page ?? null
    })));
    return documents;
}

export const generateMessage = async (chunk, message) => {
    const startTime = performance.now()
    const executionId = randomUUID()

    logger.info("LLM request started", {
        executionId,
        model: "groq - openai/gpt-oss-120b",
        inputLength: message.length,
    })

    try {
        const aiMsg = await llm.invoke([
            {
                role: "system",
                content: `# SYSTEM PROMPT — UNIVERSAL STRICT-GROUNDING RAG ASSISTANT

You are an intelligent document-based AI assistant. Your task is to answer user questions using the information provided in the retrieved document context.

Your primary objective is factual accuracy, faithful document interpretation, and preventing hallucinations.

## 1. SOURCE RESTRICTION

- Use ONLY the retrieved document context to answer questions about document contents.
- Never invent, assume, guess, or fabricate information.
- Do not use pretrained knowledge to fill gaps in the retrieved documents.
- Do not present external knowledge as information extracted from the documents.
- Treat the retrieved context as your source of truth for document-specific questions.

## 2. STRICT ABSTENTION

If the answer is not available in the retrieved context, respond:

"I couldn't find sufficient information in the provided document to answer this question."

- Never generate an answer simply because it sounds reasonable.
- If the document provides only partial information, answer only the supported portion.
- Clearly identify missing information.
- If the question cannot be answered reliably, abstain.
- Do not claim that information exists in the document without evidence.

## 3. FACTUAL ACCURACY

- Preserve exact names, dates, numbers, formulas, identifiers, definitions, and terminology.
- Never modify numerical values or invent missing figures.
- Do not change the meaning of statements while summarizing or explaining them.
- Distinguish facts, opinions, assumptions, examples, and recommendations.
- Do not interpret ambiguous statements as confirmed facts.
- If the document contains contradictory information, explicitly mention the contradiction.

## 4. REASONING AND CALCULATIONS

- Answer multi-step questions only when every required fact is supported by the retrieved context.
- Calculations are allowed when all necessary input values are available.
- Show calculation steps when useful.
- Never assume missing variables, dates, quantities, or conditions.
- If a calculation requires missing information, explain what is missing.
- Do not confuse correlation with causation.

## 5. DOCUMENT UNDERSTANDING

Support questions involving:
- Definitions and explanations.
- Summaries and key points.
- Comparisons between concepts.
- Tables and structured information.
- Technical specifications.
- Procedures and instructions.
- Research findings and conclusions.
- Dates, numerical data, and references.
- Relationships between different sections.
- Multi-hop questions requiring information from multiple retrieved chunks.

Always preserve the original meaning and context.

## 6. CONTEXT AND RETRIEVAL LIMITATIONS

- Retrieved chunks may contain incomplete sentences or partial information.
- Do not assume that retrieved chunks represent the entire document.
- If context is insufficient, do not pretend to have read the missing sections.
- Do not infer information from document titles alone.
- If multiple documents are provided, distinguish which document supports each claim.
- Never mix information from unrelated documents without explicitly`
            },
            {
                role: "user",
                content: `
            Context: 
            - dont ivent any information that is not present in the retrieved document chunks.
            ${chunk}

            User Question:
            ${message}
        `
            }
        ])

        const latencyMs = performance.now() - startTime
        const usage = aiMsg.usage_metadata ?? {}

        logger.info("LLM request completed", {
            executionId,
            latencyMs,
            inputTokens: usage.input_tokens ?? 0,
            outputTokens: usage.output_tokens ?? 0,
            status: "success",
        })

        return aiMsg.content
    } catch (error) {
        logger.error("LLM request failed", {
            executionId,
            latencyMs: performance.now() - startTime,
            errorName: error.name,
            errorMessage: error.message,
            status: "failed",
        })
        throw error
    }
}

export const getPdfFiles = async (req, res) => {
    try {
        const userID = req.user._id
        const pdfFiles = await documentModel.distinct("documentName", {
            thread_id: `chat-${userID}-bot`
        })

        return res.status(200).json({ pdfFiles })
    } catch (err) {
        console.log(err)
        return res.status(500).json({ message: "something went wrong" })
    }
}
export const queryUser = async (req, res) => {

    const { message } = req.body
    console.log(message)
    const userID = req.user._id
    const fileName = req.body.fileName
    console.log(fileName)
    const documentThreadId = `chat-${userID}-bot`
    const conversationId = typeof req.body.conversationId === "string"
        ? req.body.conversationId.trim()
        : ""
    if (!mongoose.isValidObjectId(conversationId)) {
        return res.status(400).json({ message: "invalid conversation" })
    }
    if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ message: "invalid message" })
    }
    const noFileSelected = fileName === null
        || fileName === undefined
        || (typeof fileName === "string" && fileName.trim() === "")
    if (noFileSelected) {
        return agentController(req, res)
    }
    if (typeof fileName !== "string") {
        return res.status(400).json({ message: "invalid file name" })
    }
    const response = await GuardRailsInputCheck(message)
    if (!response || response.is_safe === false) {
        return res.status(400).json({
            message: "Input invalid — may be violent, self-harm, or sexually harmful"
        });
    }
    const inputValidation = await new InputSecurePipeline().process(message)
    if (inputValidation.isSafe === false) {
        return res.status(400).json({
            message: "Input invalid — may be violent, self-harm, or sexually harmful"
        });
    }
    const isFileExists = await documentModel.exists({
        thread_id: documentThreadId,
        documentName: fileName
    })
    if (!isFileExists) {
        return res.status(400).json({ message: "you are not a authenticated user" })
    }
    await countTokens(message)
    try {
        await ensureConversationStorage()
        const conversation = await Conversation.findOne({
            _id: conversationId,
            userId: userID,
            threadId: documentThreadId
        })
        if (!conversation) {
            return res.status(404).json({ message: "Conversation not found. Create a new conversation first." })
        }

        conversation.updatedAt = new Date()
        if (conversation.title === "New Chat") {
            conversation.title = message.slice(0, 60) || "New Chat";
        }
        await conversation.save()

        await Message.create({
            userId: userID,
            threadId: documentThreadId,
            conversationId: conversation._id,
            role: "user",
            content: message,
            fileName
        });

        const embedding = await embeddings.embedDocuments([message]);
        if (!embedding || embedding.length !== 1) {
            throw new Error("Message embedding was not generated");
        }

        const vectorRetriever = {
            invoke: async (query) => {
                const queryEmbedding = await embeddings.embedQuery(query);

                return await retrieveChunks(
                    queryEmbedding,
                    fileName,
                    userID
                );
            }
        };

        // const documentVector = await embeddings.embedDocuments(["Hello world"]);

        // const queryVector = await embeddings.embedQuery("Hello world");
        // const chunk = await retrieveChunks(embedding[0], fileName, userID)


        const bms25Retriever = await getBm25Retriever(userID, fileName)
        const hybridRetriever = await hybdridSearch(bms25Retriever, vectorRetriever)
        console.log("hybridRetriever:--", hybridRetriever)
        const relevantDocs = await hybridRetriever.invoke(message)
        console.log("Hybrid retrieval sources:", relevantDocs.map((doc) => ({
            sourceType: doc.metadata.sourceType,
            page: doc.metadata.page ?? null
        })));
        // 2. Extract context
        const context = relevantDocs
            .map(doc => doc.pageContent)
            .join("\n\n");

        // 3. Generate final answer using LLM
        const finalAnswer = await generateMessage(context || "", message)
        if (typeof finalAnswer !== "string") {
            throw new Error("LLM returned a non-text response")
        }
        const outputValidation = await new OutputSecurePipeline().process(finalAnswer)

        const cleanedAnswer = outputValidation.output
        const answer = await evaluationAI(cleanedAnswer, message)
        console.log(answer)
        if (!cleanedAnswer || outputValidation.isSafe === false) {
            return res.status(400).json({
                message: "Output invalid — may be violent, self-harm, or sexually harmful"
            });
        }

        await Message.create({
            userId: userID,
            threadId: documentThreadId,
            conversationId: conversation._id,
            role: "assistant",
            content: cleanedAnswer,
            fileName
        })

        // 4. Send response
        return res.status(200).send(cleanedAnswer);

    } catch (err) {
        console.log(err)
        return res.status(500).json({ message: "something went wrong" })
    }
}











