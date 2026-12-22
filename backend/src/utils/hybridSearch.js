import { EnsembleRetriever } from "@langchain/classic/retrievers/ensemble";
import { BM25Retriever } from "@langchain/community/retrievers/bm25";
import {documentModel} from '../db/db.js'
import { Document } from "@langchain/core/documents";



const bm25Cache = new Map()

export async function getBm25Retriever(userID, fileName) {
    const key = `${userID}-${fileName}`
    if (bm25Cache.has(key)) {
        return bm25Cache.get(key)
    }
    const rows = await documentModel
        .find({
            thread_id: `chat-${userID}-bot`,
            documentName: fileName
        })
        .sort({ chunkIndex: 1 })
        .select("text documentName metadata")
        .lean()

    const docs = rows.map((row) => new Document({
        pageContent: row.text,
        metadata: {
            documentName: row.documentName,
            page: row.metadata?.page,
            sourceType: row.metadata?.page != null ? "image" : "text"
        }
    }))

    const retriever = BM25Retriever.fromDocuments(docs, { k: 10 })
    bm25Cache.set(key, retriever)
    return retriever
}



export const hybdridSearch = async (vectorRetriever,bm25Retriever) => {
     const ensembleRetriever = new EnsembleRetriever({
        retrievers: [bm25Retriever, vectorRetriever],
        weights: [0.5, 0.5]
    });
    return ensembleRetriever
}