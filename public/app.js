"use strict";

const form = document.getElementById("chat-form");
const promptInput = document.getElementById("prompt");
const messages = document.getElementById("messages");
const statusText = document.getElementById("status");
const sendButton = document.getElementById("send");

function addMessage(role, text) {
  const article = document.createElement("article");
  article.className = `message ${role}`;

  const paragraph = document.createElement("p");
  paragraph.textContent = text;

  article.appendChild(paragraph);
  messages.appendChild(article);
  messages.scrollTop = messages.scrollHeight;
}

async function sendPrompt(prompt) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ message: prompt })
  });

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }

  return payload.reply;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const prompt = promptInput.value.trim();
  if (!prompt) {
    return;
  }

  addMessage("user", prompt);
  promptInput.value = "";
  promptInput.focus();
  statusText.textContent = "Checking official sources...";
  sendButton.disabled = true;

  try {
    const reply = await sendPrompt(prompt);
    addMessage("assistant", reply);
    statusText.textContent = "Ready";
  } catch (error) {
    addMessage(
      "assistant",
      error.message || "I could not process that just now. Please try again."
    );
    statusText.textContent = "There was a problem. Please try again.";
  } finally {
    sendButton.disabled = false;
  }
});
