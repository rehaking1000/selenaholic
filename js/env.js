/* Static publishable Supabase config (URL + anon/publishable key only).
   Filled by `npm run build` when SUPABASE_* are set; safe to commit the
   publishable anon key for GitHub Pages. Never put the service-role key here. */
window.__SELENA_ENV__ = window.__SELENA_ENV__ || {
  supabaseUrl: "",
  supabaseAnonKey: ""
};
