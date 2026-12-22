import * as fs from 'node:fs/promises'
import { PDFParse } from 'pdf-parse'
import Groq from "groq-sdk";
import path from 'node:path'
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { StructureChunk } from './src/utils/structureOutput.js'

import { ChatGroq } from "@langchain/groq"
import { llm } from './src/controller/rag.controller.js';
import { ResponseFormat } from '@google/genai';
import embeddings from './src/utils/ragPipeline.js';
import documentPage from './src/model/documentPage.js';
import imageExtract from './src/model/imageExtract.js';
import { documentModel } from './src/db/db.js';
export const greeting = (req, res) => {
    res.send("hello")
}

const outputDir = path.join(process.cwd(), "public", "pdf-images");

await fs.mkdir(outputDir, { recursive: true });

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});
const generateDocumentId = (documentName) => {
    const cleanName = documentName
        .replace(/\.[^/.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    const randomNumber = Math.floor(10000 + Math.random() * 90000);

    return `${cleanName}-${randomNumber}`;
};

export const describeImage = async (docsID, userID, fileName) => {
    if (!docsID || !userID || !fileName) {
        throw new Error("documentId, userId, and fileName are required");
    }
    try {
        const imageRecords = await imageExtract.find({
            documentId: docsID,
            userId: userID
        })
        if (!imageRecords || imageRecords.length === 0) {
            return [];
        }
        for (const image of imageRecords) {
            try {
                const imagePath = path.resolve("public", image.imagePath)
                const imageBuffer = await fs.readFile(imagePath);
                const base64Image = imageBuffer.toString("base64");
                const response = await groq.chat.completions.create({
                    model: "qwen/qwen3.8-27b",
                    messages: [
                        {
                            role: "user",
                            content: [
                                {
                                    type: "text",
                                    text: `Analyze this image extracted from a PDF.

                        Describe:
                        1. What the image represents.
                        2. Important labels and text.
                        3. Important visual details.
                        4. Any relationships between objects or components.
                       5. Extract ALL tables on this page exactly as Markdown tables.
                           - Preserve every row, column header, and cell value verbatim.
                           - Do NOT summarize, skip rows, or merge cells.
                           - If a table splits across the top/bottom of the page, include the partial rows and note "Table continued".
                           - For plain text, output normally below the tables.
                        Provide a detailed, factual description.
                        Do not invent information.`
                                },
                                {
                                    type: "image_url",
                                    image_url: {
                                        url: `data:image/png;base64,${base64Image}`
                                    }
                                }
                            ]
                        }
                    ], max_tokens: 500,
                    temperature: 0.2
                })
                console.log(response)
                const text = response.choices[0].message.content;
                image.description = text
                await image.save()
                console.log("finnaly updated the image extract by updating the description..")
                console.log("text:--", text)
                const spiltter = new RecursiveCharacterTextSplitter({
                    chunkSize: 1000,
                    chunkOverlap: 200
                })
                const splitterChunk = await spiltter.createDocuments([text])
                const rawChunks = splitterChunk.map((chunk, index) => ({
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
                here is the original description : -${text}
                Here is a userMessage :- 
                ${rawChunks}
                
                `
                    },
                ])
                const parse = JSON.parse(responseChunk.content)
                const strucutredOutputChunks = StructureChunk.structure(parse.chunks).chunks
                console.log("strucutredOutputChunks:--", strucutredOutputChunks)
                const vectors = await embeddings.embedDocuments(
                    strucutredOutputChunks.map((chunk) => chunk.contextualizedText)
                )
                if (!vectors || vectors.length !== strucutredOutputChunks.length) {
                    throw new Error("Image embedding count does not match the chunk count");
                }
                const documents = strucutredOutputChunks.map((chunk, index) => ({
                    thread_id: `chat-${userID}-bot`,
                    documentName: fileName,
                    chunkIndex: index,
                    text: chunk.contextualizedText,
                    embedding: vectors[index],
                    metadata: {
                        source: fileName,
                        page: image.pageNumber
                    }
                }));
                await documentModel.insertMany(documents);
                image.status = "completed";
                image.processedAt = new Date();
                await image.save();

            } catch (err) {
                image.status = "failed";
                image.error = err.message;
                await image.save();
                console.log("err:-- while runing a loop :--- ", err)
                throw err;
            }
        }
        return "image descriptions embedded and inserted"

    }
    catch (err) {
        console.error(err)
        throw err;
    }
}
export const uploadp = async (file, userID) => {
    const fileName = file.originalname || file.filename
    try {
        if (!fileName) {
            throw new Error("file name not found")
        }
        const buffer = await fs.readFile(file.path);
        const pdfData = new PDFParse({ data: buffer });
        const result = await pdfData.getImage({
            imageThreshold: 0
        });
        const documentID = await generateDocumentId(fileName)
        let hasImages = false;
        for (const page of result.pages) {
            for (let i = 0; i < page.images.length; i++) {
                const img = page.images[i];
                // Ignore tiny images
                if (img.width <= 80 || img.height <= 80) continue;
                const imageName = `page-${page.pageNumber}-image-${i + 1}.png`;

                const pdfFolder = path.join(outputDir, path.parse(fileName).name);
                await fs.mkdir(pdfFolder, { recursive: true });
                const filePath = path.join(pdfFolder, imageName);
                const imagePath = path.relative(path.resolve("public"), filePath).replaceAll("\\", "/");
                console.log("filePath:--- ", filePath)
                await fs.writeFile(filePath, Buffer.from(img.data));
                const imageCreate = await imageExtract.create({ userId: userID, documentId: documentID, imageName, imagePath, pageNumber: page.pageNumber, })
                if (!imageCreate) {
                    throw new Error("image record was not created")
                }
                hasImages = true;
            }


        }
        if (hasImages) {
            return await describeImage(documentID, userID, fileName);
        }

    } catch (error) {
        console.error(error);
        throw error;
    }
}





// describeImage("public/pdf-images/3d834f8ebba8321b1d05ff35856f5792/photo.png")


