export const runtime = "edge";

interface LeadPayload {
  name: string;
  email: string;
  company: string;
  role: string;
  firstPrompt?: string;
  chatHistory?: string | Array<{ sender: string; text: string; createdAt?: number }>;
  model?: string;
  source?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sanitize = (value: unknown, maxLen: number): string =>
  typeof value === "string" ? value.trim().slice(0, maxLen) : "";

const formatChatHistory = (value: unknown): string => {
  if (typeof value === "string") {
    return value.trim().slice(0, 15000);
  }
  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (!entry || typeof entry !== "object") return "";
        const { sender, text } = entry as { sender?: unknown; text?: unknown };
        const speaker = sender === "user" ? "User" : "The Curator";
        const body = sanitize(text, 2000);
        return body ? `${speaker}: ${body}` : "";
      })
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 15000);
  }
  return "";
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<LeadPayload>;

    const name = sanitize(body.name, 120);
    const email = sanitize(body.email, 160).toLowerCase();
    const company = sanitize(body.company, 140);
    const role = sanitize(body.role, 120);
    const firstPrompt = sanitize(body.firstPrompt, 500);
    const chatHistory = formatChatHistory(body.chatHistory);
    const model = sanitize(body.model, 60);
    const source = sanitize(body.source, 60) || "curator-chat";

    const errors: Record<string, string> = {};
    if (name.length < 2) errors.name = "Please enter your full name.";
    if (!EMAIL_REGEX.test(email)) errors.email = "Please enter a valid email address.";
    if (company.length < 2) errors.company = "Please enter your company or organization.";
    if (role.length < 2) errors.role = "Please enter your role or title.";

    if (Object.keys(errors).length > 0) {
      return Response.json(
        { ok: false, error: "Please complete all required fields.", errors },
        { status: 400 }
      );
    }

    const record = {
      timestamp: new Date().toISOString(),
      name,
      email,
      company,
      role,
      firstPrompt,
      chatHistory,
      model,
      source,
    };

    const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL;

    if (!webhookUrl) {
      console.warn(
        "[curator/lead] GOOGLE_SHEETS_WEBHOOK_URL is not configured. Lead captured locally only:",
        record
      );
      return Response.json({
        ok: true,
        persisted: false,
        profile: { name, email, company, role, registeredAt: record.timestamp },
      });
    }

    const sheetResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
      redirect: "follow",
    });

    if (!sheetResponse.ok) {
      const detail = await sheetResponse.text().catch(() => "");
      console.error("[curator/lead] Google Sheets webhook failed:", sheetResponse.status, detail);
      return Response.json(
        {
          ok: false,
          error: "Unable to record your details right now. Please try again in a moment.",
        },
        { status: 502 }
      );
    }

    return Response.json({
      ok: true,
      persisted: true,
      profile: { name, email, company, role, registeredAt: record.timestamp },
    });
  } catch (error: unknown) {
    console.error("[curator/lead] Error:", error);
    return Response.json(
      { ok: false, error: "Invalid request payload. Please try again." },
      { status: 500 }
    );
  }
}
