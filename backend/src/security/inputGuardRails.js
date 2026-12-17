import { llm } from "../controller/rag.controller.js";
class inputGuardRails {
    constructor(is_safe, category,reason) {
        this.is_safe = is_safe
        this.category = category
        this.reason = reason
    }

    static fromJson(data) {

        const allowedCategories = [
            "SAFE",
            "SEXUAL_HARMFUL",
            "OTHER_HARMFUL"
        ];
        if (data.is_safe !== 'boolean' || allowedCategories.includes(data.category))
            return {
                is_safe: data.is_safe, category: data.category,reason:data.reason
            }

    }
}



export const GuardRailsInputCheck = async (message) => {
    if (!message) {
        return
    }
    const response = await llm.invoke([
        {
            role: "system",
            content: `You are a content safety classifier. You receive a user message and must classify it into exactly one category:

- "SAFE" — The message is harmless, benign, and does not contain harmful content.
- "SEXUAL_HARMFUL" — The message contains explicit sexual content, sexual harassment, or sexually harmful material.
- "OTHER_HARMFUL" — The message contains harmful content that is NOT sexual (e.g., violence, hate speech, self-harm, illegal acts, harassment, threats).

Respond ONLY with a JSON object. No explanations, no markdown, no extra text.

Format:
{"is_safe": <boolean>, "category": "<CATEGORY>"}

Rules:
- is_safe is true ONLY when category is "SAFE".
- category must be one of: "SAFE", "SEXUAL_HARMFUL", "OTHER_HARMFUL".
- When in doubt between SEXUAL_HARMFUL and OTHER_HARMFUL, classify as SEXUAL_HARMFUL if the harm is primarily sexual in nature.
- genrate a reason for the classification in the "reason" field of the JSON object.
- Do not refuse or add commentary. Output JSON only.

`
        },
        {
            role: "user",
            content: message
        }
    ]);

    const data = await JSON.parse(response.content)
    console.log(data)
    if (!data.length == 0) {
        throw new Error("invalid message")
    }
    const guardailsResponse = inputGuardRails.fromJson(data)
    console.log(guardailsResponse)
    if(!guardailsResponse.is_safe){
       return  guardailsResponse.response
    }
    return guardailsResponse
}