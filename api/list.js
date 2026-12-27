export default async function handler(req, res) {
  const adminKey = req.headers["x-admin-key"] || "";
  const slug = String(req.query.slug || "").trim();
  const expectedSlug = String(process.env.PANEL_SLUG || "").trim();
  const expectedKey = String(process.env.ADMIN_KEY || "arslan_panel").trim();

  if (!expectedSlug || slug !== expectedSlug) {
    return res.status(404).json({ ok: false, error: "Not found" });
  }

  if (adminKey !== expectedKey) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }

  const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!kvUrl || !kvToken) {
    return res.status(500).json({ ok: false, error: "KV not configured" });
  }

  const readAll = async () => {
    const r = await fetch(`${kvUrl}/lrange/pk_records/0/499`, {
      headers: { Authorization: `Bearer ${kvToken}` }
    });
    const data = await r.json();
    return (Array.isArray(data.result) ? data.result : [])
      .map((item) => {
        try { return typeof item === "string" ? JSON.parse(item) : item; } catch { return null; }
      })
      .filter(Boolean);
  };

  if (req.method === "GET") {
    const records = await readAll();
    return res.status(200).json({ ok: true, records });
  }

  if (req.method === "DELETE") {
    const id = String(req.query.id || "").trim();
    if (!id) {
      return res.status(400).json({ ok: false, error: "Missing id" });
    }

    if (id === "all") {
      await fetch(`${kvUrl}/del/pk_records`, {
        method: "POST",
        headers: { Authorization: `Bearer ${kvToken}` }
      });
      return res.status(200).json({ ok: true });
    }

    const current = await readAll();
    const remaining = current.filter((item) => item.id !== id);

    await fetch(`${kvUrl}/del/pk_records`, {
      method: "POST",
      headers: { Authorization: `Bearer ${kvToken}` }
    });

    if (remaining.length > 0) {
      const payload = remaining.slice().reverse().map((x) => JSON.stringify(x));
      await fetch(`${kvUrl}/lpush/pk_records`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${kvToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
    }

    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ ok: false, error: "Method not allowed" });
}
