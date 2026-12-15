/**
 * Bundaset Frontend Runtime Configuration
 *
 * Local single-server mode: leave apiBaseUrl as "" (uses same origin).
 * Separate-host deployment (e.g. Vercel/Netlify frontend -> Render/Railway backend):
 *   set apiBaseUrl to your deployed backend URL without a trailing slash, e.g.:
 *   apiBaseUrl: "https://bundaset-api.onrender.com"
 */
(function (global) {
  const existing = global.BUNDASET_CONFIG || {};
  const metaApi = document.querySelector('meta[name="bundaset-api-base"]')?.getAttribute("content") || "";
  const apiBaseUrl = String(existing.apiBaseUrl || metaApi || "").replace(/\/+$/, "");

  global.BUNDASET_CONFIG = {
    ...existing,
    apiBaseUrl,
  };

  global.bundasetApiUrl = function (path) {
    const clean = String(path || "");
    if (/^https?:\/\//i.test(clean)) return clean;
    if (!apiBaseUrl) return clean;
    return `${apiBaseUrl}${clean.startsWith("/") ? clean : `/${clean}`}`;
  };

  global.bundasetMediaUrl = function (src) {
    const clean = String(src || "");
    if (!clean) return "";
    if (/^(https?:|data:|blob:)/i.test(clean)) return clean;
    if (clean.startsWith("/api/") || clean.startsWith("/uploads/")) {
      return global.bundasetApiUrl(clean);
    }
    return clean;
  };
})(window);
