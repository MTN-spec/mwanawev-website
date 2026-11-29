/**
 * ============================================================================
 * THE NATIONAL MINERAL INTELLIGENCE HUB — LIVE BACKEND & POSTGIS CONFIG
 * Routes all /api/* requests to the live FastAPI + PostgreSQL/PostGIS server.
 * ============================================================================
 */
(function () {
    const isLocalHost =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";

    const DEFAULT_API_BASE = isLocalHost
        ? "http://127.0.0.1:8000"
        : "https://api.mtnspec.co.zw";

    function getApiBase() {
        const override = localStorage.getItem("nmih_api_base");
        return (override && override.trim()) ? override.trim().replace(/\/+$/, "") : DEFAULT_API_BASE;
    }

    window.NMIH_API = {
        getBase: getApiBase,
        setBase: function (url) {
            if (url && url.trim()) {
                localStorage.setItem("nmih_api_base", url.trim().replace(/\/+$/, ""));
            } else {
                localStorage.removeItem("nmih_api_base");
            }
            window.location.reload();
        },
        url: function (path) {
            if (!path.startsWith("/")) path = "/" + path;
            return getApiBase() + path;
        },
        status: { connected: false, engine: "checking", boreholes: 0, claims: 0 }
    };

    // Transparently route relative /api/* fetch calls to NMIH_API_BASE and attach SSO Bearer token
    const nativeFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        if (typeof input === "string" && input.startsWith("/api/")) {
            const opts = Object.assign({}, init || {});
            const token = localStorage.getItem("mtnspec_sso_token");
            if (token) {
                opts.headers = Object.assign({}, opts.headers || {}, {
                    "Authorization": "Bearer " + token
                });
            }
            return nativeFetch(window.NMIH_API.url(input), opts);
        }
        return nativeFetch(input, init);
    };

    // Probe /api/health on startup to update live PostGIS badge
    async function probeBackendHealth() {
        try {
            const res = await nativeFetch(window.NMIH_API.url("/api/health"));
            if (res.ok) {
                const data = await res.json();
                const db = data.database || {};
                window.NMIH_API.status = {
                    connected: Boolean(db.connected),
                    apiOnline: true,
                    engine: db.engine || "FastAPI",
                    boreholes: db.boreholes_count || 0,
                    claims: db.claims_count || 0
                };
                window.dispatchEvent(new CustomEvent("nmih:backend-status", { detail: window.NMIH_API.status }));
                return;
            }
        } catch (e) {
            // Backend unreachable
        }
        window.NMIH_API.status = { connected: false, apiOnline: false, engine: "Offline" };
        window.dispatchEvent(new CustomEvent("nmih:backend-status", { detail: window.NMIH_API.status }));
    }

    window.addEventListener("DOMContentLoaded", probeBackendHealth);
})();
