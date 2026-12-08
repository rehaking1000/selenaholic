(() => {
  // Static-only config: publishable project URL + anon key from js/env.js.
  // No server endpoint required (works on GitHub Pages and static hosts).
  window.selenaLoadSupabaseConfig = async function selenaLoadSupabaseConfig() {
    const env = window.__SELENA_ENV__ || {};
    return {
      supabaseUrl: String(env.supabaseUrl || "").trim(),
      supabaseAnonKey: String(env.supabaseAnonKey || "").trim(),
    };
  };
})();
