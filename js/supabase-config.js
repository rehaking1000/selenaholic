(() => {
  const empty = { supabaseUrl: "", supabaseAnonKey: "" };

  function fromWindow() {
    const env = window.__SELENA_ENV__ || {};
    return {
      supabaseUrl: String(env.supabaseUrl || "").trim(),
      supabaseAnonKey: String(env.supabaseAnonKey || "").trim(),
    };
  }

  window.selenaLoadSupabaseConfig = async function selenaLoadSupabaseConfig() {
    try {
      const res = await fetch("/api/public-config", {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const data = await res.json();
        const supabaseUrl = String(data.supabaseUrl || "").trim();
        const supabaseAnonKey = String(data.supabaseAnonKey || "").trim();
        if (supabaseUrl && supabaseAnonKey) {
          window.__SELENA_ENV__ = { supabaseUrl, supabaseAnonKey };
          return { supabaseUrl, supabaseAnonKey };
        }
      }
    } catch (_) {
      /* fall through to static env.js / empty */
    }
    const fallback = fromWindow();
    return fallback.supabaseUrl && fallback.supabaseAnonKey ? fallback : empty;
  };
})();
