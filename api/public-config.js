// Public runtime config for the static frontend.
// Returns only the project URL + publishable anon key (never service-role).
module.exports = function handler(req, res) {
  const method = req.method || "GET";
  if (method !== "GET" && method !== "HEAD") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    res.end("Method Not Allowed");
    return;
  }

  const payload = {
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
  };

  res.setHeader("Cache-Control", "no-store");
  if (typeof res.status === "function" && typeof res.json === "function") {
    // Vercel / Express-style
    if (method === "HEAD") {
      res.status(200).end();
      return;
    }
    res.status(200).json(payload);
    return;
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (method === "HEAD") {
    res.end();
    return;
  }
  res.end(JSON.stringify(payload));
};
