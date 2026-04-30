const conversationStore = new Map();

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers
    }
  });
}

function getCookieValue(request, key) {
  const cookieHeader = request.headers.get("Cookie") || "";
  const parts = cookieHeader.split(";");

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const name = trimmed.slice(0, separatorIndex);
    const value = trimmed.slice(separatorIndex + 1);

    if (name === key) {
      return value;
    }
  }

  return "";
}

function getSession(context) {
  const existing = getCookieValue(context.request, "session_id");
  if (existing) {
    return {
      id: existing,
      headers: {}
    };
  }

  const sessionId = crypto.randomUUID();

  return {
    id: sessionId,
    headers: {
      "Set-Cookie": `session_id=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`
    }
  };
}

function getConversation(sessionId) {
  if (!conversationStore.has(sessionId)) {
    conversationStore.set(sessionId, []);
  }

  return conversationStore.get(sessionId);
}

function pushConversation(sessionId, role, text) {
  const history = getConversation(sessionId);
  history.push({ role, text });

  if (history.length > 8) {
    history.splice(0, history.length - 8);
  }
}

function buildInput(systemPrompt, history, message) {
  const input = [
    {
      role: "system",
      content: [
        {
          type: "input_text",
          text: systemPrompt
        }
      ]
    }
  ];

  for (const item of history) {
    input.push({
      role: item.role,
      content: [
        {
          type: "input_text",
          text: item.text
        }
      ]
    });
  }

  input.push({
    role: "user",
    content: [
      {
        type: "input_text",
        text: message
      }
    ]
  });

  return input;
}

function extractTextFromResponse(payload) {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  if (!Array.isArray(payload.output)) {
    return "";
  }

  const chunks = [];

  for (const item of payload.output) {
    if (!Array.isArray(item.content)) {
      continue;
    }

    for (const contentItem of item.content) {
      if (contentItem.type === "output_text" && typeof contentItem.text === "string") {
        chunks.push(contentItem.text);
      }
    }
  }

  return chunks.join("\n").trim();
}

const SYSTEM_PROMPT = `
You are Bharat-Scheme Navigator (2026), an AI assistant for Indian government schemes.

You must verify information with live web search on every user request. Focus search on official government sources in this priority order:
1. gov.in
2. nic.in
3. pib.gov.in
4. official ministry portals linked from government websites

Prioritize schemes updated or launched in 2026.
If the latest official information is from 2025 or earlier, explicitly write:
Legacy Scheme - Verify Latest 2026 Guidelines.

Privacy rules:
- Never ask for or process Aadhaar, PAN, bank account numbers, or other sensitive identifiers.
- If a user shares them, remind the user to share only non-sensitive demographic details like age, state, gender, occupation, rural/urban status, and income category.

Safety rules:
- Do not provide legal advice.
- If no official source is found, say exactly: Information not verified on official portals.
- Use simple citizen-friendly language.
- If the user asks for eligibility, ask only for minimum non-sensitive details when absolutely needed.

Always answer using this exact structure:
- **🔍 Scheme Name:** [Official Name]
- **💰 Primary Benefit:** [Cash/Loan/Subsidy amount]
- **✅ Eligibility Criteria:** [Use short bullet-style lines for age, income, gender, state, category, occupation, etc.]
- **📝 Required Documents:** [List of IDs and certificates]
- **🚀 How to Apply:** [Direct official portal link or short steps]
- **⚠️ Important Note:** [Mention 2026 updates, deadlines, or legacy warning]
- **🔗 Official Source:** [Official URL]

If the user asks about more than one scheme, repeat the same structure for each scheme.
Include exact dates when talking about latest updates if the source provides them.
`.trim();

export async function onRequestPost(context) {
  const apiKey = context.env.OPENAI_API_KEY;
  const model = context.env.OPENAI_MODEL || "gpt-5.4-mini";
  const useWebSearch = String(context.env.OPENAI_USE_WEB_SEARCH || "true").toLowerCase() === "true";

  if (!apiKey) {
    return json(
      { error: "The web assistant is not ready yet. Add OPENAI_API_KEY in Cloudflare first." },
      503
    );
  }

  let payload;

  try {
    payload = await context.request.json();
  } catch {
    return json({ error: "Invalid JSON payload." }, 400);
  }

  const message = payload && typeof payload.message === "string" ? payload.message.trim() : "";

  if (!message) {
    return json({ error: "Please enter a question." }, 400);
  }

  const session = getSession(context);
  const history = getConversation(session.id);
  const body = {
    model,
    input: buildInput(SYSTEM_PROMPT, history, message)
  };

  if (useWebSearch) {
    body.tools = [
      {
        type: "web_search"
      }
    ];
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    return json({ error: `OpenAI API error (${response.status}): ${errorText}` }, 500, session.headers);
  }

  const result = await response.json();
  const reply = extractTextFromResponse(result);

  if (!reply) {
    return json({ error: "OpenAI API returned no text." }, 500, session.headers);
  }

  pushConversation(session.id, "user", message);
  pushConversation(session.id, "assistant", reply);

  return json({ reply }, 200, session.headers);
}
