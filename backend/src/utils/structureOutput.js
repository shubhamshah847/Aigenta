export class StructureChunk {
    constructor(chunk) {
        this.chunks = chunk;
    }

    static structure(chunks) {
        return {
            chunks: chunks.map((chunk, index) => ({
                chunkId: ` ${chunk.chunkId}`,
                contextualizedText:chunk.contextualizedText
            }))
        };
    }
}

