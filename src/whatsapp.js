"use strict";

const { config } = require("./config");

async function sendWhatsAppText(to, body) {
  const response = await fetch(
    `https://graph.facebook.com/v23.0/${config.whatsappPhoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.whatsappAccessToken}`
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: {
          preview_url: false,
          body
        }
      })
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`WhatsApp send error (${response.status}): ${errorText}`);
  }

  return response.json();
}

async function sendLongWhatsAppText(to, text) {
  const maxLength = 3500;

  if (text.length <= maxLength) {
    await sendWhatsAppText(to, text);
    return;
  }

  const parts = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    let cut = remaining.lastIndexOf("\n", maxLength);
    if (cut < maxLength * 0.5) {
      cut = remaining.lastIndexOf(" ", maxLength);
    }
    if (cut === -1) {
      cut = maxLength;
    }

    parts.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }

  if (remaining) {
    parts.push(remaining);
  }

  for (let index = 0; index < parts.length; index += 1) {
    const prefix = parts.length > 1 ? `Part ${index + 1}/${parts.length}\n\n` : "";
    await sendWhatsAppText(to, `${prefix}${parts[index]}`);
  }
}

function getIncomingText(message) {
  if (message.type === "text" && message.text && typeof message.text.body === "string") {
    return message.text.body.trim();
  }

  if (message.type === "interactive" && message.interactive) {
    if (message.interactive.button_reply && message.interactive.button_reply.title) {
      return message.interactive.button_reply.title.trim();
    }

    if (message.interactive.list_reply && message.interactive.list_reply.title) {
      return message.interactive.list_reply.title.trim();
    }
  }

  return "";
}

module.exports = {
  getIncomingText,
  sendLongWhatsAppText
};
