// Security headers for the built website (written into build/.htaccess for
// Apache by write-htaccess.js; the backend API gets its own from helmet).
//
// Content-Security-Policy - the browser only runs this site's own scripts and
//   only talks to this site and the API, so an injected <script> or a link to
//   another server is refused even if an XSS bug ever slipped in:
//     script-src 'self'          no inline or outside scripts (the build has none)
//     style-src 'unsafe-inline'  MUI adds its styles at runtime as <style> tags
//     connect-src <API origin>   the only server the pages may call
//     frame-ancestors 'none'     no other site can show the app in a frame
// Plus: no MIME sniffing, no referrer sent to other sites, no camera /
// microphone / location access.

function securityHeaders(apiUrl) {
  let apiOrigin = "";
  try {
    apiOrigin = apiUrl ? new URL(apiUrl).origin : "";
  } catch {
    apiOrigin = "";
  }
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  return {
    "Content-Security-Policy": csp,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
}

module.exports = { securityHeaders };
