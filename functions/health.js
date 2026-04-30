export function onRequestGet(context) {
  const openaiConfigured = Boolean(context.env.OPENAI_API_KEY);

  return Response.json({
    ok: true,
    service: "bharat-scheme-navigator-cloudflare",
    web: true,
    openaiConfigured
  });
}
