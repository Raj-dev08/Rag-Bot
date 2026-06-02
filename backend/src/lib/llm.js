import dotenv from "dotenv";

dotenv.config();

import { ChatOpenAI } from "@langchain/openai";

export const llm = new ChatOpenAI({
    model: "meta/llama-3.3-70b-instruct",
    apiKey: process.env.AI_API_KEY,
    configuration: {
        baseURL: process.env.AI_URL
    },
    streaming: true
});