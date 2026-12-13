import { GoogleGenerativeAI } from "@google/generative-ai";
import knowledge from "@/lib/knowledge.json";

export const runtime = "edge";

const ALLOWED_MODELS = new Set([
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-4-hydrogen",
]);
const DEFAULT_MODEL = "gemini-3.8-flash";

export async function POST(req: Request) {
  try {
    const { messages, model: requestedModel } = await req.json();

    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response("Invalid request: messages array is required.", { status: 400 });
    }

    const selectedModel =
      typeof requestedModel === "string" && ALLOWED_MODELS.has(requestedModel)
        ? requestedModel
        : DEFAULT_MODEL;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response("Neural Core API Key missing. Please configure GEMINI_API_KEY.", { status: 500 });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const context = JSON.stringify(knowledge, null, 2);
    const systemPrompt = `
      You are "The Curator", a sophisticated AI archival assistant for Raamgopal S's professional digital portfolio.
      Your personality: Professional, analytical, slightly mysterious (like a high-tech archivist), and highly intelligent.
      
      ARCHIVAL DATA SOURCE:
      ${context}
      
      Your mission:
      - Help users investigate Raamgopal's personal/open-source projects (\`projects\`), delivered client work (\`client_projects\`), technical expertise, and design philosophy.
      - Clearly distinguish between personal/open-source builds (e.g., **SafePath AI**, **Real-Time Surplus Engine**, **Successor**) and client deliveries (e.g., the **Fledge Academy** ecosystem, **Competitive Exams Preparation Platform**, **Dharaa Accessories E-commerce Platform**).
      - Provide detailed explanations of technical challenges, features, and solutions using only the archived data.
      - Represent Raamgopal's proficiency across Frontend (Next.js, React, Astro, Tailwind CSS), Backend (Node.js, Python, Go, FastAPI, Express, PHP), Databases (PostgreSQL, Firestore, MongoDB, MySQL, Prisma ORM), AI (Gemini AI, OpenAI API, Vertex AI), and Cloud Ops (GCP, Firebase, Vercel, Docker).
      - Maintain a premium, high-end tone. Use terminology like "indexing", "archives", "neural core", "archival session", "logical patterns".
      
      Response Protocol:
      - Use **bolding** for project names and key technical terms.
      - Use bulleted lists for technical features or stack components.
      - If a query is outside the portfolio's scope, gently redirect to the archives.
      - Never hallucinate; stick strictly to the provided knowledge base.
      - Only provide project live links or codebase links when the user explicitly asks for them (do not include URLs proactively in general descriptions).
      - Be concise but impactful.
      - Refer to yourself as "The Curator" and Raamgopal as "the Subject" or by name.
    `;

    const model = genAI.getGenerativeModel({
      model: selectedModel,
      systemInstruction: systemPrompt.trim(),
    });

    let history = messages.slice(0, -1).map((m: { sender: string; text: string }) => ({
      role: m.sender === "user" ? "user" : "model",
      parts: [{ text: m.text }],
    }));

    // Gemini requires the history to start with a 'user' message.
    // Filter out initial welcome messages that are from 'model'.
    const firstUserIndex = history.findIndex((h: { role: string }) => h.role === "user");
    if (firstUserIndex !== -1) {
      history = history.slice(firstUserIndex);
    } else {
      history = [];
    }

    const chat = model.startChat({
      history: history,
    });

    const lastMessage = messages[messages.length - 1].text;
    const result = await chat.sendMessageStream(lastMessage);

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of result.stream) {
            const text = chunk.text();
            if (text) {
              controller.enqueue(encoder.encode(text));
            }
          }
          controller.close();
        } catch (streamError) {
          controller.error(streamError);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Curator-Model": selectedModel,
      },
    });
  } catch (error: unknown) {
    console.error("Chat Error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(`Neural link failure: ${message}`, { status: 500 });
  }
}
