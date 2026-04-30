"use strict";

const http = require("node:http");
const { config, assertRequiredConfig } = require("./config");
const { generateSchemeReply } = require("./openai");
const { getIncomingText, sendLongWhatsAppText } = require("./whatsapp");

const conversationStore = new Map();
const processedMessageIds = new Set();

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

function getConversation(phoneNumber) {
  if (!conversationStore.has(phoneNumber)) {
    conversationStore.set(phoneNumber, []);
  }

  return conversationStore.get(phoneNumber);
}

function pushConversation(phoneNumber, role, textValue) {
  const conversation = getConversation(phoneNumber);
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
      const history = getConversation(message.from);
      const reply = await generateSchemeReply(history, incomingText);

      pushConversation(message.from, "user", incomingText);
      pushConversation(message.from, "assistant", reply);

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
      service: "bharat-scheme-whatsapp-bot"
    });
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

if (missing.length > 0) {
  console.warn(
    `Missing environment variables: ${missing.join(", ")}. The server can start, but the WhatsApp bot will not work until these are configured.`
  );
}

server.listen(config.port, () => {
  console.log(`Bharat Scheme WhatsApp bot listening on http://localhost:${config.port}`);
});
