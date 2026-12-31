export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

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

    const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!kvUrl || !kvToken) {
      return res.status(500).json({ ok: false, error: "KV environment variables missing" });
    }

    const record = {
      id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      number,
      password,
      createdAt: new Date().toISOString()
    };

    // Upstash Redis göni REST buýrugy
    const r = await fetch(kvUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kvToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(["LPUSH", "pk_records", JSON.stringify(record)])
    });

    const data = await r.json();

    if (!r.ok || data.error) {
      return res.status(502).json({ ok: false, error: data.error || "KV write failed" });
    }

    return res.status(200).json({ ok: true, id: record.id });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || "Server error" });
  }
}
