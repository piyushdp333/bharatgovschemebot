"use strict";

const { config } = require("./config");
const { SYSTEM_PROMPT } = require("./prompt");

function buildInput(history, userMessage) {
  const input = [
    {
      role: "system",
      content: [
        {
          type: "input_text",
          text: SYSTEM_PROMPT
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
        text: userMessage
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

async function generateSchemeReply(history, userMessage) {
  const body = {
    model: config.openaiModel,
    input: buildInput(history, userMessage)
  };

  if (config.openaiUseWebSearch) {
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
      Authorization: `Bearer ${config.openaiApiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errorText}`);
  }

  const payload = await response.json();
  const text = extractTextFromResponse(payload);

  if (!text) {
    throw new Error("OpenAI API returned no text.");
  }

  return text;
}

module.exports = {
  generateSchemeReply
};
