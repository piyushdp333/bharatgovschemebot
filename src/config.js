"use strict";

const fs = require("node:fs");
const path = require("node:path");

function loadDotEnv() {
  const envPath = path.join(process.cwd(), ".env");

  if (!fs.existsSync(envPath)) {
    return;
  }

  const raw = fs.readFileSync(envPath, "utf8");
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

const config = {
  port: Number(process.env.PORT || 3000),
  webhookVerifyToken: process.env.WEBHOOK_VERIFY_TOKEN || "",
  whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || "",
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  openaiModel: process.env.OPENAI_MODEL || "gpt-5.4-mini",
  openaiUseWebSearch: String(process.env.OPENAI_USE_WEB_SEARCH || "true").toLowerCase() === "true"
};

function assertRequiredConfig() {
  const missing = [];

  if (!config.openaiApiKey) {
    missing.push("OPENAI_API_KEY");
  }

  return missing;
}

function getMissingWhatsAppConfig() {
  const missing = [];

  if (!config.webhookVerifyToken) {
    missing.push("WEBHOOK_VERIFY_TOKEN");
  }

  if (!config.whatsappAccessToken) {
    missing.push("WHATSAPP_ACCESS_TOKEN");
  }

  if (!config.whatsappPhoneNumberId) {
    missing.push("WHATSAPP_PHONE_NUMBER_ID");
  }

  return missing;
}

module.exports = {
  config,
  assertRequiredConfig,
  getMissingWhatsAppConfig
};
