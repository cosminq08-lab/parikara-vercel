export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const number = String(body.accountNumber || "").trim();
    const password = String(body.accountPassword || "").trim();

    if (!/^\+993\d{8}$/.test(number) || password.length < 8) {
      return res.status(400).json({ ok: false, error: "Invalid input" });
    }

    const record = {
      id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      number,
      password,
      createdAt: new Date().toLocaleString("ru-RU")
    };

    const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!kvUrl || !kvToken) {
      return res.status(500).json({ ok: false, error: "KV not configured" });
    }

    const r = await fetch(`${kvUrl}/lpush/pk_records`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kvToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify([JSON.stringify(record)])
    });

    if (!r.ok) {
      return res.status(502).json({ ok: false, error: "KV write failed" });
    }

    return res.status(200).json({ ok: true, id: record.id });
  } catch {
    return res.status(400).json({ ok: false, error: "Bad request" });
  }
}
