// Pages Function: GET /api/health – Lebenszeichen für Deployment-Checks.
// Hier kommen in Phase 3 Login und D1-Zugriffe hinzu.
export const onRequestGet = () =>
  Response.json({ ok: true, time: new Date().toISOString() });
