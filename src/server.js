"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { config, assertRequiredConfig, getMissingWhatsAppConfig } = require("./config");
const { generateSchemeReply } = require("./openai");
const { getIncomingText, sendLongWhatsAppText } = require("./whatsapp");

const conversationStore = new Map();
const processedMessageIds = new Set();
const publicDir = path.join(__dirname, "public");
const staticFiles = {
  "/": {
    filePath: path.join(publicDir, "index.html"),
    contentType: "text/html; charset=utf-8"
  },
  "/styles.css": {
    filePath: path.join(publicDir, "styles.css"),
    contentType: "text/css; charset=utf-8"
  },
  "/app.js": {
    filePath: path.join(publicDir, "app.js"),
    contentType: "application/javascript; charset=utf-8"
  }
};

function json(response, statusCode, body) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(body));
}

function text(response, statusCode, body) {
  response.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8"
  });
  response.end(body);
}

function withCookie(response, cookieValue) {
  response.setHeader(
    "Set-Cookie",
    `session_id=${cookieValue}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`
  );
}

function readCookies(request) {
  const header = request.headers.cookie || "";
  const cookies = {};

  for (const entry of header.split(";")) {
    const trimmed = entry.trim();
    if (!trimmed) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex);
    const value = trimmed.slice(separatorIndex + 1);
    cookies[key] = value;
  }

  return cookies;
}

function getSessionKey(request, response) {
  const cookies = readCookies(request);
  if (cookies.session_id) {
    return `web:${cookies.session_id}`;
  }

  const sessionId = crypto.randomUUID();
  withCookie(response, sessionId);
  return `web:${sessionId}`;
}

function getConversation(key) {
  if (!conversationStore.has(key)) {
    conversationStore.set(key, []);
  }

  return conversationStore.get(key);
}

function pushConversation(key, role, textValue) {
  const conversation = getConversation(key);
  conversation.push({ role, text: textValue });

  if (conversation.length > 8) {
    conversation.splice(0, conversation.length - 8);
  }
}

function collectMessages(payload) {
  const messages = [];
  const entries = Array.isArray(payload.entry) ? payload.entry : [];

  for (const entry of entries) {
    const changes = Array.isArray(entry.changes) ? entry.changes : [];

    for (const change of changes) {
      const valueMessages = change && change.value && Array.isArray(change.value.messages)
        ? change.value.messages
        : [];

      for (const message of valueMessages) {
        messages.push(message);
      }
    }
  }

  return messages;
}

async function parseJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk.toString("utf8");

      if (body.length > 1024 * 1024) {
        reject(new Error("Request body too large."));
        request.destroy();
      }
    });

    request.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });

    request.on("error", reject);
  });
}

function serveStatic(response, pathname) {
  const match = staticFiles[pathname];
  if (!match) {
    return false;
  }

  const contents = fs.readFileSync(match.filePath);
  response.writeHead(200, { "Content-Type": match.contentType });
  response.end(contents);
  return true;
}

async function handleWebChat(request, response) {
  if (!config.openaiApiKey) {
    json(response, 503, {
      error: "The web assistant is not ready yet. Add OPENAI_API_KEY in Render first."
    });
    return;
  }

  let payload;

  try {
    payload = await parseJsonBody(request);
  } catch (error) {
    json(response, 400, { error: "Invalid JSON payload." });
    return;
  }

  const message = payload && typeof payload.message === "string" ? payload.message.trim() : "";

  if (!message) {
    json(response, 400, { error: "Please enter a question." });
    return;
  }

  const sessionKey = getSessionKey(request, response);

  try {
    const history = getConversation(sessionKey);
    const reply = await generateSchemeReply(history, message);

    pushConversation(sessionKey, "user", message);
    pushConversation(sessionKey, "assistant", reply);

    json(response, 200, { reply });
  } catch (error) {
    console.error("Web chat failed:", error);
    json(response, 500, {
      error: "I could not process that just now. Please try again in a moment."
    });
  }
}

async function handleWebhookPost(request, response) {
  let payload;

  try {
    payload = await parseJsonBody(request);
  } catch (error) {
    json(response, 400, { error: "Invalid JSON payload." });
    return;
  }

  json(response, 200, { received: true });

  if (payload.object !== "whatsapp_business_account") {
    return;
  }

  if (getMissingWhatsAppConfig().length > 0) {
    console.warn("WhatsApp webhook was called before WhatsApp secrets were fully configured.");
    return;
  }

  const messages = collectMessages(payload);

  for (const message of messages) {
    if (!message || !message.from || !message.id) {
      continue;
    }

    if (processedMessageIds.has(message.id)) {
      continue;
    }

    processedMessageIds.add(message.id);

    const incomingText = getIncomingText(message);

    if (!incomingText) {
      await sendLongWhatsAppText(
        message.from,
        "Please send your question as a text message. For eligibility checks, share only age, state, income category, gender, occupation, and similar non-sensitive details."
      );
      continue;
    }

    try {
      const history = getConversation(`wa:${message.from}`);
      const reply = await generateSchemeReply(history, incomingText);

      pushConversation(`wa:${message.from}`, "user", incomingText);
      pushConversation(`wa:${message.from}`, "assistant", reply);

      await sendLongWhatsAppText(message.from, reply);
    } catch (error) {
      console.error("Message handling failed:", error);

      await sendLongWhatsAppText(
        message.from,
        "I could not process that just now. Please try again in a moment. Do not share Aadhaar, PAN, bank details, or other sensitive numbers."
      );
    }
  }
}

function handleWebhookVerify(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === config.webhookVerifyToken) {
    text(response, 200, challenge || "");
    return;
  }

  text(response, 403, "Verification failed");
}

const server = http.createServer(async (request, response) => {
  if (!request.url) {
    text(response, 404, "Not found");
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method === "GET" && url.pathname === "/health") {
    json(response, 200, {
      ok: true,
      service: "bharat-scheme-navigator",
      web: true,
      whatsappConfigured: getMissingWhatsAppConfig().length === 0
    });
    return;
  }

  if (request.method === "GET" && serveStatic(response, url.pathname)) {
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/chat") {
    await handleWebChat(request, response);
    return;
  }

  if (request.method === "GET" && url.pathname === "/webhook") {
    handleWebhookVerify(request, response);
    return;
  }

  if (request.method === "POST" && url.pathname === "/webhook") {
    await handleWebhookPost(request, response);
    return;
  }

  text(response, 404, "Not found");
});

const missing = assertRequiredConfig();
const missingWhatsApp = getMissingWhatsAppConfig();

if (missing.length > 0) {
  console.warn(
    `Missing environment variables: ${missing.join(", ")}. The AI assistant will not work until these are configured.`
  );
}

if (missingWhatsApp.length > 0) {
  console.warn(
    `Missing WhatsApp environment variables: ${missingWhatsApp.join(", ")}. The public web bot can still run, but WhatsApp messaging will stay disabled until these are configured.`
  );
}

server.listen(config.port, () => {
  console.log(`Bharat Scheme Navigator listening on http://localhost:${config.port}`);
});
