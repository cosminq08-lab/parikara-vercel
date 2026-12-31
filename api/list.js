export default async function handler(req, res) {
  const adminKey = req.headers["x-admin-key"] || "";
  const expectedKey = String(process.env.ADMIN_KEY || "arslan_panel").trim();

  if (adminKey !== expectedKey) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }

  const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!kvUrl || !kvToken) {
    return res.status(500).json({ ok: false, error: "KV environment variables missing" });
  }

  const redisCmd = async (cmdArray) => {
    const r = await fetch(kvUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kvToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(cmdArray)
    });
    const data = await r.json();
    if (!r.ok || data.error) {
      throw new Error(data.error || "Redis command failed");
    }
    return data.result;
  };

  try {
    const readAll = async () => {
      const result = await redisCmd(["LRANGE", "pk_records", "0", "499"]);
      return (Array.isArray(result) ? result : [])
        .map((item) => {
          try {
            return typeof item === "string" ? JSON.parse(item) : item;
          } catch {
            return null;
          }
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
        await redisCmd(["DEL", "pk_records"]);
        return res.status(200).json({ ok: true });
      }

      const remaining = (await readAll()).filter((item) => item.id !== id);
      await redisCmd(["DEL", "pk_records"]);

      if (remaining.length > 0) {
        const items = remaining.slice().reverse().map((x) => JSON.stringify(x));
        await redisCmd(["LPUSH", "pk_records", ...items]);
      }

      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || "Server error" });
  }
}
