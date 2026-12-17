import { encodingForModel } from "js-tiktoken";

const encoding = encodingForModel("gpt-4o");

export function countTokens(text) {
  const tokenLen =  encoding.encode(text).length;
  const MAX_QUERY_TOKENS = 1000;
  console.log("token length", tokenLen)
if (tokenLen > MAX_QUERY_TOKENS) {
  return res.status(400).json({
    error: "Query exceeds the token limit.",
    actualTokens: queryTokens,
    maxAllowed: MAX_QUERY_TOKENS
  });
}
}


