/**
 * ============================================================================
 * MTN-SPEC UNIFIED SOVEREIGN IDENTITY, RBAC & FLAGSHIP SSO GATE (2026)
 * Protects all flagship platforms (Mineral Hub, AgriShield, PayWega, Change It)
 * while keeping the main corporate website (mtnspec.co.zw) publicly accessible.
 * ============================================================================
 */
(function () {
    const TOKEN_KEY = "mtnspec_sso_token";
    const USER_KEY = "mtnspec_sso_user";

    function detectFlagship() {
        const scriptTag = document.querySelector("script[data-flagship]");
        if (scriptTag) return scriptTag.getAttribute("data-flagship");
        const p = window.location.pathname.toLowerCase();
        if (p.includes("mineral-hub")) return "mineral-hub";
        if (p.includes("agrishield")) return "agrishield";
        if (p.includes("paywega")) return "paywega";
        if (p.includes("app.html") || p.includes("changeit")) return "changeit";
        return "mtnspec-flagship";
    }

    function getApiBase() {
        if (window.NMIH_API && typeof window.NMIH_API.getBase === "function") {
            return window.NMIH_API.getBase();
        }
        const override = localStorage.getItem("nmih_api_base");
        if (override && override.trim()) return override.trim().replace(/\/+$/, "");
        const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
        return isLocal ? "http://127.0.0.1:8000" : "https://api.mtnspec.co.zw";
    }

    const FLAGSHIP_LABELS = {
        "mineral-hub": "Mineral Hub",
        "agrishield": "Agri-Shield",
        "paywega": "PayWega",
        "changeit": "Change It"
    };

    // Configurable background visuals per flagship (swap video/poster paths anytime)
    const FLAGSHIP_BG = {
        "mineral-hub": { video: "hero_video.mp4", poster: "bg/bg-satellite-earth.jpg" },
        "agrishield":  { video: "hero_video.mp4", poster: "bg/bg-dji-mavic3.jpg" },
        "paywega":     { video: "hero_video.mp4", poster: "bg/bg-cosmos-night-earth.jpg" },
        "changeit":    { video: "hero_video.mp4", poster: "hero_transport.png" }
    };

    const FLAGSHIP = detectFlagship();
    const ASSET_PREFIX = FLAGSHIP === "changeit" ? "" : "../";

    function resolveMediaUrl(rawUrl) {
        if (!rawUrl) return "";
        if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
        if (rawUrl.startsWith("/uploads/")) return getApiBase() + rawUrl;
        return ASSET_PREFIX + rawUrl.replace(/^\/+/, "");
    }

    function getSession() {
        try {
            const token = localStorage.getItem(TOKEN_KEY);
            const user = JSON.parse(localStorage.getItem(USER_KEY) || "null");
            if (token && user && user.email) return { token, user };
        } catch (e) {}
        return null;
    }

    function saveSession(token, user) {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    }

    async function clearSession() {
        const token = localStorage.getItem(TOKEN_KEY);
        if (token) {
            try {
                await fetch(getApiBase() + "/api/auth/logout", {
                    method: "POST",
                    headers: { "Authorization": `Bearer ${token}` }
                });
            } catch (e) {}
        }
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        window.location.reload();
    }

    function injectAuthStyles() {
        if (document.getElementById("mtnspec-sso-styles")) return;
        const style = document.createElement("style");
        style.id = "mtnspec-sso-styles";
        style.textContent = `
            #mtnspec-auth-gate {
                position: fixed; inset: 0; z-index: 99999;
                background: #050a12;
                display: flex; align-items: center; justify-content: center;
                padding: 20px; font-family: 'Inter', 'Outfit', system-ui, sans-serif; color: #f8fafc;
                overflow: hidden;
            }
            .ms-auth-bg-video {
                position: absolute; inset: 0; width: 100%; height: 100%;
                object-fit: cover; z-index: 0; opacity: 0.55;
            }
            .ms-auth-bg-scrim {
                position: absolute; inset: 0; z-index: 1;
                background: radial-gradient(circle at 50% 40%, rgba(5, 10, 18, 0.35), rgba(5, 10, 18, 0.85));
            }
            #mtnspec-auth-gate.hidden { display: none !important; }
            .ms-auth-card {
                position: relative; z-index: 2;
                width: 100%; max-width: 400px;
                background: rgba(11, 18, 30, 0.78);
                backdrop-filter: blur(22px);
                border: 1px solid rgba(16, 185, 129, 0.32);
                border-radius: 20px;
                padding: 26px;
                box-shadow: 0 30px 80px rgba(0, 0, 0, 0.78);
            }
            .ms-auth-badge {
                display: inline-flex; align-items: center; gap: 6px;
                font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
                padding: 4px 10px; border-radius: 999px;
                background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3);
                margin-bottom: 12px;
            }
            .ms-auth-title { font-size: 21px; font-weight: 800; color: #ffffff; margin: 0 0 4px; }
            .ms-auth-sub { font-size: 12.5px; color: #94a3b8; margin: 0 0 18px; }
            .ms-auth-tabs {
                display: grid; grid-template-columns: 1fr 1fr; gap: 6px;
                background: rgba(15, 23, 42, 0.9); padding: 4px; border-radius: 10px;
                border: 1px solid rgba(148, 163, 184, 0.16); margin-bottom: 18px;
            }
            .ms-auth-tab {
                padding: 8px; border: none; border-radius: 7px; cursor: pointer;
                font-size: 12.5px; font-weight: 600; color: #94a3b8; background: transparent;
                transition: all 0.18s;
            }
            .ms-auth-tab.active { background: #10b981; color: #022c22; font-weight: 700; }
            .ms-field { margin-bottom: 12px; }
            .ms-field label { display: block; font-size: 11px; font-weight: 600; color: #cbd5e1; margin-bottom: 5px; }
            .ms-field input {
                width: 100%; box-sizing: border-box;
                padding: 10px 12px; border-radius: 9px;
                background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(148, 163, 184, 0.25);
                color: #f8fafc; font-size: 13px; outline: none;
            }
            .ms-field input:focus { border-color: #10b981; box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.15); }
            .ms-submit-btn {
                width: 100%; padding: 11px; border: none; border-radius: 10px;
                background: linear-gradient(135deg, #10b981, #059669);
                color: #022c22; font-weight: 800; font-size: 13.5px; cursor: pointer;
                margin-top: 6px; transition: transform 0.15s;
            }
            .ms-submit-btn:hover { transform: translateY(-1px); }
            .ms-error {
                font-size: 12px; color: #fca5a5; background: rgba(239, 68, 68, 0.12);
                border: 1px solid rgba(239, 68, 68, 0.35); padding: 8px 10px; border-radius: 8px;
                margin-bottom: 12px; display: none;
            }
            .ms-auth-footer {
                margin-top: 16px; display: flex; justify-content: space-between; align-items: center;
                font-size: 11.5px; color: #64748b;
            }
            .ms-auth-footer a { color: #38bdf8; text-decoration: none; font-weight: 600; }
            #mtnspec-identity-pill {
                position: fixed; bottom: 24px; left: 24px; z-index: 9990;
                display: flex; align-items: center; gap: 10px;
                padding: 8px 12px; border-radius: 999px;
                background: rgba(11, 18, 28, 0.92); backdrop-filter: blur(14px);
                border: 1px solid rgba(16, 185, 129, 0.35); color: #f8fafc;
                font-family: 'Inter', system-ui, sans-serif; font-size: 12px;
                box-shadow: 0 10px 28px rgba(0,0,0,0.5);
            }
            .ms-id-avatar {
                width: 28px; height: 28px; border-radius: 50%;
                background: linear-gradient(135deg, #10b981, #0284c7);
                display: flex; align-items: center; justify-content: center;
                font-weight: 800; font-size: 11px; color: #fff;
            }
            .ms-role-tag {
                font-size: 9.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px;
                background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3);
            }
            .ms-pill-btn {
                border: none; background: rgba(148, 163, 184, 0.14); color: #e2e8f0;
                border-radius: 6px; padding: 4px 8px; font-size: 11px; font-weight: 600; cursor: pointer;
            }
            .ms-pill-btn:hover { background: rgba(16, 185, 129, 0.25); color: #fff; }
            #mtnspec-audit-modal {
                position: fixed; inset: 0; z-index: 100000;
                background: rgba(5, 10, 18, 0.82); backdrop-filter: blur(10px);
                display: flex; align-items: center; justify-content: center; padding: 20px;
                font-family: 'Inter', system-ui, sans-serif; color: #e2e8f0;
            }
            #mtnspec-audit-modal.hidden { display: none !important; }
            .ms-audit-box {
                width: 100%; max-width: 920px; max-height: 85vh; overflow-y: auto;
                background: #0b121c; border: 1px solid rgba(16, 185, 129, 0.35);
                border-radius: 16px; padding: 22px; box-shadow: 0 24px 60px rgba(0,0,0,0.8);
            }
            .ms-audit-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
            .ms-audit-table th, .ms-audit-table td {
                text-align: left; padding: 8px 10px; border-bottom: 1px solid rgba(148, 163, 184, 0.14);
            }
            .ms-audit-table th { color: #34d399; font-size: 11px; text-transform: uppercase; }
        `;
        document.head.appendChild(style);
    }

    function renderAuthGate() {
        const bg = FLAGSHIP_BG[FLAGSHIP] || { video: "hero_video.mp4", poster: "bg/bg-satellite-earth.jpg" };
        const gate = document.createElement("div");
        gate.id = "mtnspec-auth-gate";
        gate.innerHTML = `
            <video class="ms-auth-bg-video" autoplay muted loop playsinline preload="auto" poster="${ASSET_PREFIX}${bg.poster}">
                <source src="${ASSET_PREFIX}${bg.video}" type="video/mp4">
            </video>
            <div class="ms-auth-bg-scrim"></div>
            <div class="ms-auth-card">
                <div class="ms-auth-badge">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <span>MTN-SPEC ACCESS</span>
                </div>
                <h2 class="ms-auth-title">${FLAGSHIP_LABELS[FLAGSHIP] || "MTN-SPEC"}</h2>
                <p class="ms-auth-sub">Sign in to continue.</p>

                <div class="ms-auth-tabs">
                    <button type="button" class="ms-auth-tab active" data-mode="login">Sign In</button>
                    <button type="button" class="ms-auth-tab" data-mode="register">Create Account</button>
                </div>

                <div class="ms-error" id="ms-auth-error"></div>

                <form id="ms-auth-form">
                    <div id="ms-reg-fields" style="display:none;">
                        <div class="ms-field">
                            <label>Full Name</label>
                            <input type="text" id="ms-name" placeholder="Full name" />
                        </div>
                        <div class="ms-field">
                            <label>Organization</label>
                            <input type="text" id="ms-org" placeholder="Company or organization" />
                        </div>
                        <div class="ms-field">
                            <label>Phone</label>
                            <input type="text" id="ms-phone" placeholder="+263 77 ..." />
                        </div>
                    </div>
                    <div class="ms-field">
                        <label>Email</label>
                        <input type="email" id="ms-email" required placeholder="name@company.co.zw" />
                    </div>
                    <div class="ms-field">
                        <label>Password</label>
                        <input type="password" id="ms-password" required placeholder="••••••••" />
                    </div>
                    <button type="submit" class="ms-submit-btn" id="ms-submit-btn">Sign In</button>
                </form>

                <form id="ms-otp-form" style="display:none;">
                    <div class="ms-field">
                        <label>6-Digit Email Verification Code</label>
                        <input type="text" id="ms-otp-code" maxlength="6" placeholder="123456" style="text-align:center;letter-spacing:0.35em;font-size:18px;font-weight:700;" required />
                    </div>
                    <button type="submit" class="ms-submit-btn" id="ms-otp-btn">Verify Email Code</button>
                    <button type="button" id="ms-resend-otp" style="width:100%;margin-top:8px;background:none;border:none;color:#38bdf8;font-size:12px;cursor:pointer;">Resend 6-digit code</button>
                </form>

                <div id="ms-pending-box" style="display:none;padding:14px;border-radius:10px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);font-size:12.5px;color:#d1fae5;line-height:1.5;">
                    <strong>Email Verified.</strong><br>
                    Your account is pending MTN-SPEC Administrator approval. You will be notified once access is granted.
                    <div style="margin-top:10px;">
                        <button type="button" id="ms-back-login" class="ms-pill-btn">Back to Sign In</button>
                    </div>
                </div>

                <div class="ms-auth-footer">
                    <a href="https://mtnspec.co.zw">&larr; mtnspec.co.zw</a>
                    <span>SSO</span>
                </div>
            </div>
        `;
        document.body.appendChild(gate);

        // Fetch live DB-configured background video/poster for this flagship
        (async function loadDynamicBgMedia() {
            try {
                const res = await fetch(`${getApiBase()}/api/flagships/media?flagship=${encodeURIComponent(FLAGSHIP)}`);
                if (!res.ok) return;
                const data = await res.json();
                const item = (data.media || [])[0];
                if (!item) return;
                const videoEl = gate.querySelector(".ms-auth-bg-video");
                if (!videoEl) return;
                if (item.poster_url) videoEl.setAttribute("poster", resolveMediaUrl(item.poster_url));
                if (item.overlay_opacity !== undefined) videoEl.style.opacity = String(item.overlay_opacity);
                if (item.video_url) {
                    const srcEl = videoEl.querySelector("source");
                    const resolved = resolveMediaUrl(item.video_url);
                    if (srcEl && srcEl.getAttribute("src") !== resolved) {
                        srcEl.setAttribute("src", resolved);
                        videoEl.load();
                    }
                }
            } catch (e) {}
        })();

        let mode = "login";
        let pendingEmail = "";
        const authForm = document.getElementById("ms-auth-form");
        const otpForm = document.getElementById("ms-otp-form");
        const pendingBox = document.getElementById("ms-pending-box");
        const errBox = document.getElementById("ms-auth-error");
        const regFields = document.getElementById("ms-reg-fields");
        const submitBtn = document.getElementById("ms-submit-btn");

        function showOtpStep(email) {
            pendingEmail = email;
            authForm.style.display = "none";
            pendingBox.style.display = "none";
            otpForm.style.display = "block";
            errBox.style.display = "none";
        }

        function showPendingStep() {
            authForm.style.display = "none";
            otpForm.style.display = "none";
            pendingBox.style.display = "block";
            errBox.style.display = "none";
        }

        document.getElementById("ms-back-login").addEventListener("click", () => {
            pendingBox.style.display = "none";
            otpForm.style.display = "none";
            authForm.style.display = "block";
            errBox.style.display = "none";
        });

        gate.querySelectorAll(".ms-auth-tab").forEach(tab => {
            tab.addEventListener("click", () => {
                gate.querySelectorAll(".ms-auth-tab").forEach(t => t.classList.remove("active"));
                tab.classList.add("active");
                mode = tab.getAttribute("data-mode");
                authForm.style.display = "block";
                otpForm.style.display = "none";
                pendingBox.style.display = "none";
                regFields.style.display = mode === "register" ? "block" : "none";
                submitBtn.textContent = mode === "register" ? "Create Account" : "Sign In";
                errBox.style.display = "none";
            });
        });

        authForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            errBox.style.display = "none";
            submitBtn.disabled = true;
            submitBtn.textContent = "Signing in...";

            const email = document.getElementById("ms-email").value.trim();
            const password = document.getElementById("ms-password").value;
            const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
            const payload = mode === "register"
                ? {
                    email,
                    password,
                    name: document.getElementById("ms-name").value.trim() || email.split("@")[0],
                    organization: document.getElementById("ms-org").value.trim() || "Independent",
                    phone: document.getElementById("ms-phone").value.trim() || "0000000",
                    flagship_app: FLAGSHIP
                }
                : { email, password, flagship_app: FLAGSHIP };

            try {
                const res = await fetch(getApiBase() + endpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    if (String(data.detail || "").startsWith("EMAIL_NOT_VERIFIED")) {
                        showOtpStep(email);
                        return;
                    }
                    if (String(data.detail || "").startsWith("PENDING_APPROVAL")) {
                        showPendingStep();
                        return;
                    }
                    throw new Error(data.detail || `Authentication failed (${res.status})`);
                }
                if (data.requires_otp) {
                    showOtpStep(data.email || email);
                    return;
                }
                saveSession(data.token, data.user);
                gate.classList.add("hidden");
                mountIdentityPill(data.user, data.token);
            } catch (err) {
                errBox.textContent = err.message;
                errBox.style.display = "block";
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = mode === "register" ? "Create Account" : "Sign In";
            }
        });

        otpForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            errBox.style.display = "none";
            const otpBtn = document.getElementById("ms-otp-btn");
            otpBtn.disabled = true;
            otpBtn.textContent = "Verifying...";
            try {
                const code = document.getElementById("ms-otp-code").value.trim();
                const res = await fetch(getApiBase() + "/api/auth/verify-otp", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: pendingEmail, otp_code: code })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || "Invalid verification code");
                showPendingStep();
            } catch (err) {
                errBox.textContent = err.message;
                errBox.style.display = "block";
            } finally {
                otpBtn.disabled = false;
                otpBtn.textContent = "Verify Email Code";
            }
        });

        document.getElementById("ms-resend-otp").addEventListener("click", async () => {
            if (!pendingEmail) return;
            errBox.style.display = "none";
            try {
                const res = await fetch(getApiBase() + "/api/auth/resend-otp", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: pendingEmail })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || "Could not resend code");
                errBox.style.display = "block";
                errBox.style.color = "#a7f3d0";
                errBox.textContent = "A new 6-digit verification code has been sent.";
            } catch (err) {
                errBox.style.color = "#fca5a5";
                errBox.textContent = err.message;
                errBox.style.display = "block";
            }
        });
    }

    function mountIdentityPill(user, token) {
        if (document.getElementById("mtnspec-identity-pill")) return;
        const initials = (user.name || user.email || "U")
            .split(" ")
            .map(s => s[0])
            .join("")
            .slice(0, 2)
            .toUpperCase();

        const pill = document.createElement("div");
        pill.id = "mtnspec-identity-pill";
        pill.innerHTML = `
            <div class="ms-id-avatar">${initials}</div>
            <div>
                <div style="font-weight:700; line-height:1.2;">${user.name || user.email}</div>
                <div style="font-size:10px; color:#94a3b8;">${user.organization || "Verified"}</div>
            </div>
            <span class="ms-role-tag">${user.role || "MEMBER"}</span>
            ${user.role === "FOUNDER_ADMIN" ? `<button id="ms-audit-btn" class="ms-pill-btn" type="button">Who's Who</button>` : ""}
            <button id="ms-logout-btn" class="ms-pill-btn" type="button">Sign Out</button>
        `;
        document.body.appendChild(pill);

        document.getElementById("ms-logout-btn").addEventListener("click", clearSession);
        const auditBtn = document.getElementById("ms-audit-btn");
        if (auditBtn) {
            auditBtn.addEventListener("click", () => openAuditModal(token));
        }

        // Sync top-bar profile name if inside Mineral Hub
        const hubName = document.querySelector(".user-name");
        const hubRole = document.querySelector(".user-role");
        if (hubName && user.name) hubName.textContent = user.name;
        if (hubRole && user.role) hubRole.textContent = `${user.role} • ${user.organization || ""}`;
    }

    async function openAuditModal(token) {
        let modal = document.getElementById("mtnspec-audit-modal");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "mtnspec-audit-modal";
            modal.innerHTML = `
                <div class="ms-audit-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                        <div>
                            <h3 style="margin:0; font-size:17px; color:#fff;">MTN-SPEC Access Control & "Who's Who" Audit</h3>
                            <p style="margin:3px 0 0; font-size:12px; color:#94a3b8;">Live PostgreSQL identity registry and flagship login trail</p>
                        </div>
                        <button id="ms-audit-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:22px;cursor:pointer;">&times;</button>
                    </div>
                    <div id="ms-audit-content">Loading live audit logs...</div>
                </div>
            `;
            document.body.appendChild(modal);
            document.getElementById("ms-audit-close").addEventListener("click", () => modal.classList.add("hidden"));
        }
        modal.classList.remove("hidden");
        const box = document.getElementById("ms-audit-content");
        try {
            const [res, mediaRes] = await Promise.all([
                fetch(getApiBase() + "/api/admin/audit-log", {
                    headers: { "Authorization": `Bearer ${token}` }
                }),
                fetch(getApiBase() + "/api/flagships/media").catch(() => null)
            ]);
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || "Failed to fetch audit log");
            const mediaJson = mediaRes && mediaRes.ok ? await mediaRes.json() : { media: [] };
            const mediaMap = {};
            (mediaJson.media || []).forEach(m => { mediaMap[m.flagship_app] = m; });

            const ROLES = ["FOUNDER_ADMIN", "EXECUTIVE_INVESTOR", "GEOLOGIST", "MINER_OPERATOR", "AGRONOMIST", "EXECUTIVE_VIEWER"];
            const usersRows = (data.users || []).map(u => `
                <tr>
                    <td><strong>${u.full_name}</strong><br><span style="color:#94a3b8;font-size:11px;">${u.email}</span></td>
                    <td>${u.organization || "-"}</td>
                    <td>
                        <select class="ms-role-select" data-uid="${u.user_id}" data-active="${u.is_active}" style="background:#0f172a;color:#38bdf8;border:1px solid rgba(56,189,248,0.35);border-radius:6px;padding:4px 6px;font-size:11px;font-weight:700;">
                            ${ROLES.map(r => `<option value="${r}" ${u.role === r ? "selected" : ""}>${r}</option>`).join("")}
                        </select>
                    </td>
                    <td>
                        <button type="button" class="ms-toggle-active" data-uid="${u.user_id}" data-role="${u.role}" data-active="${u.is_active}" style="padding:4px 8px;border-radius:6px;border:none;font-size:10.5px;font-weight:700;cursor:pointer;background:${u.is_active ? "rgba(16,185,129,0.2)" : (u.approval_status === "PENDING_APPROVAL" ? "rgba(56,189,248,0.22)" : "rgba(239,68,68,0.2)")};color:${u.is_active ? "#34d399" : (u.approval_status === "PENDING_APPROVAL" ? "#38bdf8" : "#fca5a5")};">
                            ${u.is_active ? "ACTIVE (SUSPEND)" : (u.approval_status === "PENDING_APPROVAL" ? "APPROVE ACCESS" : (u.approval_status || "INACTIVE (ACTIVATE)"))}
                        </button>
                    </td>
                    <td>${u.last_login_at ? new Date(u.last_login_at).toLocaleString() : "Never"}</td>
                </tr>
            `).join("");

            const loginRows = (data.recent_logins || []).map(s => `
                <tr>
                    <td>${s.full_name} (${s.email})</td>
                    <td><span class="ms-role-tag">${s.flagship_app}</span></td>
                    <td>${s.role}</td>
                    <td>${s.ip_address || "-"}</td>
                    <td>${new Date(s.login_at).toLocaleString()}</td>
                </tr>
            `).join("");

            const secRows = (data.security_events || []).map(ev => `
                <tr>
                    <td><span class="ms-role-tag" style="color:${ev.event_type === "FAILED_LOGIN" || ev.event_type === "ACCESS_DENIED" ? "#fca5a5" : "#fbbf24"};border-color:rgba(251,191,36,0.35);">${ev.event_type}</span></td>
                    <td>${ev.email || "-"}</td>
                    <td>${ev.flagship_app || "-"}</td>
                    <td>${ev.detail || "-"}</td>
                    <td>${new Date(ev.created_at).toLocaleString()}</td>
                </tr>
            `).join("");

            box.innerHTML = `
                <h4 style="color:#34d399; margin:12px 0 4px;">Registered Users & RBAC Controls (${(data.users || []).length})</h4>
                <table class="ms-audit-table">
                    <thead><tr><th>User</th><th>Organization</th><th>Role</th><th>Status</th><th>Last Login</th></tr></thead>
                    <tbody>${usersRows || "<tr><td colspan='5'>No users recorded yet.</td></tr>"}</tbody>
                </table>
                <h4 style="color:#38bdf8; margin:20px 0 4px;">Recent Flagship Access Stream</h4>
                <table class="ms-audit-table">
                    <thead><tr><th>Identity</th><th>Flagship</th><th>Role</th><th>IP</th><th>Timestamp</th></tr></thead>
                    <tbody>${loginRows || "<tr><td colspan='5'>No sessions recorded yet.</td></tr>"}</tbody>
                </table>
                <h4 style="color:#fbbf24; margin:20px 0 4px;">Security Audit Events (Failed Logins, Suspensions & Role Changes)</h4>
                <table class="ms-audit-table">
                    <thead><tr><th>Event</th><th>Email</th><th>App</th><th>Detail</th><th>Timestamp</th></tr></thead>
                    <tbody>${secRows || "<tr><td colspan='5'>No security events recorded yet.</td></tr>"}</tbody>
                </table>
                <h4 style="color:#a7f3d0; margin:22px 0 6px;">Flagship Login Media (Database-Driven Video &amp; Poster)</h4>
                <table class="ms-audit-table">
                    <thead><tr><th>Flagship</th><th>Video URL</th><th>Poster URL</th><th>Upload / Save</th></tr></thead>
                    <tbody>
                        ${Object.keys(FLAGSHIP_LABELS).map(fk => {
                            const cur = mediaMap[fk] || FLAGSHIP_BG[fk] || { video_url: "hero_video.mp4", poster_url: "bg/bg-satellite-earth.jpg" };
                            const vVal = cur.video_url || cur.video || "";
                            const pVal = cur.poster_url || cur.poster || "";
                            return `
                                <tr>
                                    <td><strong>${FLAGSHIP_LABELS[fk]}</strong><br><span style="color:#94a3b8;font-size:10px;">${fk}</span></td>
                                    <td><input type="text" class="ms-media-video" data-fk="${fk}" value="${vVal}" style="width:100%;background:#0f172a;color:#e2e8f0;border:1px solid rgba(148,163,184,0.25);border-radius:6px;padding:5px 7px;font-size:11px;" /></td>
                                    <td><input type="text" class="ms-media-poster" data-fk="${fk}" value="${pVal}" style="width:100%;background:#0f172a;color:#e2e8f0;border:1px solid rgba(148,163,184,0.25);border-radius:6px;padding:5px 7px;font-size:11px;" /></td>
                                    <td style="white-space:nowrap;">
                                        <label class="ms-pill-btn" style="display:inline-block;margin-right:4px;cursor:pointer;">
                                            Upload Video
                                            <input type="file" class="ms-media-upload" data-fk="${fk}" accept="video/mp4,video/webm,video/quicktime" style="display:none;" />
                                        </label>
                                        <button type="button" class="ms-pill-btn ms-media-save" data-fk="${fk}" style="background:#10b981;color:#022c22;font-weight:700;">Save</button>
                                    </td>
                                </tr>
                            `;
                        }).join("")}
                    </tbody>
                </table>
            `;

            async function updateUserAccess(uid, role, isActive) {
                const updRes = await fetch(getApiBase() + "/api/admin/users/role", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
                    body: JSON.stringify({
                        user_id: uid,
                        role,
                        allowed_flagships: ["mineral-hub", "agrishield", "paywega", "changeit"],
                        is_active: isActive
                    })
                });
                if (!updRes.ok) {
                    const errD = await updRes.json().catch(() => ({}));
                    alert(errD.detail || "Failed to update user");
                } else {
                    openAuditModal(token);
                }
            }

            box.querySelectorAll(".ms-role-select").forEach(sel => {
                sel.addEventListener("change", () => {
                    updateUserAccess(sel.getAttribute("data-uid"), sel.value, sel.getAttribute("data-active") === "true");
                });
            });
            box.querySelectorAll(".ms-toggle-active").forEach(btn => {
                btn.addEventListener("click", () => {
                    const currentlyActive = btn.getAttribute("data-active") === "true";
                    updateUserAccess(btn.getAttribute("data-uid"), btn.getAttribute("data-role"), !currentlyActive);
                });
            });

            box.querySelectorAll(".ms-media-save").forEach(btn => {
                btn.addEventListener("click", async () => {
                    const fk = btn.getAttribute("data-fk");
                    const videoUrl = box.querySelector(`.ms-media-video[data-fk="${fk}"]`).value.trim();
                    const posterUrl = box.querySelector(`.ms-media-poster[data-fk="${fk}"]`).value.trim();
                    btn.textContent = "Saving...";
                    const r = await fetch(getApiBase() + "/api/admin/flagships/media", {
                        method: "POST",
                        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
                        body: JSON.stringify({ flagship_app: fk, video_url: videoUrl, poster_url: posterUrl, overlay_opacity: 0.55 })
                    });
                    if (!r.ok) {
                        const errD = await r.json().catch(() => ({}));
                        alert(errD.detail || "Failed to save media config");
                        btn.textContent = "Save";
                    } else {
                        openAuditModal(token);
                    }
                });
            });

            box.querySelectorAll(".ms-media-upload").forEach(inp => {
                inp.addEventListener("change", async () => {
                    if (!inp.files || !inp.files[0]) return;
                    const fk = inp.getAttribute("data-fk");
                    const fd = new FormData();
                    fd.append("flagship_app", fk);
                    fd.append("media_type", "video");
                    fd.append("file", inp.files[0]);
                    const r = await fetch(getApiBase() + "/api/admin/flagships/media/upload", {
                        method: "POST",
                        headers: { "Authorization": `Bearer ${token}` },
                        body: fd
                    });
                    if (!r.ok) {
                        const errD = await r.json().catch(() => ({}));
                        alert(errD.detail || "Upload failed");
                    } else {
                        openAuditModal(token);
                    }
                });
            });
        } catch (err) {
            box.innerHTML = `<p style="color:#fca5a5;">${err.message}</p>`;
        }
    }

    function init() {
        injectAuthStyles();
        const session = getSession();
        if (session) {
            mountIdentityPill(session.user, session.token);
            window.MTNSPEC_USER = session.user;
            window.MTNSPEC_TOKEN = session.token;
        } else {
            renderAuthGate();
        }
    }

    window.addEventListener("DOMContentLoaded", init);
})();
