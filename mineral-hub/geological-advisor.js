/**
 * ============================================================================
 * THE NATIONAL MINERAL INTELLIGENCE HUB — AI GEOLOGICAL ADVISOR (POSTGIS RAG)
 * Floating Executive Advisory Drawer connected to /api/ai/advisor & /api/spatial/analyze
 * ============================================================================
 */
(function () {
    let activeTarget = {
        name: "Mimosa North Hill (Wedza Subchamber)",
        lat: -20.262773,
        lng: 29.815219
    };

    function injectStyles() {
        if (document.getElementById("geo-advisor-styles")) return;
        const style = document.createElement("style");
        style.id = "geo-advisor-styles";
        style.textContent = `
            #geo-advisor-fab {
                position: fixed;
                bottom: 24px;
                right: 24px;
                z-index: 1200;
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 12px 18px;
                border-radius: 999px;
                background: linear-gradient(135deg, #065f46 0%, #0f172a 100%);
                border: 1px solid rgba(16, 185, 129, 0.55);
                color: #ecfdf5;
                font-size: 13px;
                font-weight: 700;
                letter-spacing: 0.02em;
                cursor: pointer;
                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55), 0 0 20px rgba(16, 185, 129, 0.25);
                transition: transform 0.2s ease, box-shadow 0.2s ease;
            }
            #geo-advisor-fab:hover {
                transform: translateY(-2px);
                box-shadow: 0 16px 36px rgba(0, 0, 0, 0.65), 0 0 26px rgba(16, 185, 129, 0.45);
            }
            #geo-advisor-drawer {
                position: fixed;
                bottom: 84px;
                right: 24px;
                width: 430px;
                max-width: calc(100vw - 32px);
                height: 580px;
                max-height: calc(100vh - 120px);
                z-index: 1201;
                display: flex;
                flex-direction: column;
                background: rgba(11, 18, 28, 0.96);
                backdrop-filter: blur(18px);
                border: 1px solid rgba(16, 185, 129, 0.35);
                border-radius: 16px;
                box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75);
                overflow: hidden;
                color: #e2e8f0;
                font-family: 'Inter', system-ui, sans-serif;
            }
            #geo-advisor-drawer.hidden { display: none; }
            .ga-header {
                padding: 14px 16px;
                background: linear-gradient(90deg, rgba(16, 185, 129, 0.14), rgba(15, 23, 42, 0.9));
                border-bottom: 1px solid rgba(148, 163, 184, 0.16);
                display: flex;
                align-items: center;
                justify-content: space-between;
            }
            .ga-title { font-size: 13.5px; font-weight: 700; color: #f8fafc; }
            .ga-sub { font-size: 11px; color: #94a3b8; margin-top: 2px; display: flex; align-items: center; gap: 6px; }
            .ga-db-pill {
                font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px;
                background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35);
            }
            .ga-db-pill.offline {
                background: rgba(245, 158, 11, 0.15); color: #fbbf24; border-color: rgba(245, 158, 11, 0.35);
            }
            .ga-target-bar {
                padding: 9px 14px;
                background: rgba(15, 23, 42, 0.75);
                border-bottom: 1px solid rgba(148, 163, 184, 0.12);
                font-size: 11.5px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 8px;
            }
            .ga-chips {
                padding: 10px 14px 6px;
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
            }
            .ga-chip {
                font-size: 11px;
                padding: 5px 10px;
                border-radius: 999px;
                background: rgba(30, 41, 59, 0.9);
                border: 1px solid rgba(16, 185, 129, 0.25);
                color: #a7f3d0;
                cursor: pointer;
                transition: background 0.15s;
            }
            .ga-chip:hover { background: rgba(16, 185, 129, 0.2); }
            .ga-messages {
                flex: 1;
                overflow-y: auto;
                padding: 12px 14px;
                display: flex;
                flex-direction: column;
                gap: 10px;
                font-size: 12.5px;
                line-height: 1.55;
            }
            .ga-msg {
                padding: 10px 12px;
                border-radius: 10px;
                max-width: 94%;
                white-space: pre-wrap;
            }
            .ga-msg.user {
                align-self: flex-end;
                background: rgba(16, 185, 129, 0.18);
                border: 1px solid rgba(16, 185, 129, 0.35);
                color: #ecfdf5;
            }
            .ga-msg.assistant {
                align-self: flex-start;
                background: rgba(30, 41, 59, 0.85);
                border: 1px solid rgba(148, 163, 184, 0.18);
                color: #e2e8f0;
            }
            .ga-input-row {
                padding: 10px 12px;
                border-top: 1px solid rgba(148, 163, 184, 0.16);
                display: flex;
                gap: 8px;
                background: rgba(15, 23, 42, 0.95);
            }
            .ga-input-row input {
                flex: 1;
                background: rgba(30, 41, 59, 0.9);
                border: 1px solid rgba(148, 163, 184, 0.25);
                border-radius: 8px;
                padding: 9px 12px;
                color: #f8fafc;
                font-size: 12.5px;
                outline: none;
            }
            .ga-input-row button {
                padding: 0 14px;
                border-radius: 8px;
                border: none;
                background: #10b981;
                color: #022c22;
                font-weight: 700;
                font-size: 12.5px;
                cursor: pointer;
            }
        `;
        document.head.appendChild(style);
    }

    function mountAdvisorUI() {
        if (document.getElementById("geo-advisor-fab")) return;
        injectStyles();

        const fab = document.createElement("button");
        fab.id = "geo-advisor-fab";
        fab.type = "button";
        fab.innerHTML = `<span class="ai-pulse-dot"></span><span>AI Geological Advisor</span>`;

        const drawer = document.createElement("div");
        drawer.id = "geo-advisor-drawer";
        drawer.className = "hidden";
        drawer.innerHTML = `
            <div class="ga-header">
                <div>
                    <div class="ga-title">MTN-SPEC Geological AI Advisor</div>
                    <div class="ga-sub">
                        <span id="ga-db-pill" class="ga-db-pill offline">Checking DB...</span>
                        <span>PostGIS Spatial RAG</span>
                    </div>
                </div>
                <div style="display:flex; gap:6px; align-items:center;">
                    <button id="ga-config-btn" type="button" title="Configure Live API Server URL" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:14px;">⚙️</button>
                    <button id="ga-close-btn" type="button" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:18px;">&times;</button>
                </div>
            </div>
            <div class="ga-target-bar">
                <span id="ga-target-label" style="color:#34d399; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                    📍 ${activeTarget.name}
                </span>
                <span id="ga-coords-label" style="color:#94a3b8; font-family:monospace; flex-shrink:0;">
                    ${activeTarget.lat.toFixed(4)}, ${activeTarget.lng.toFixed(4)}
                </span>
            </div>
            <div class="ga-chips">
                <button class="ga-chip" data-q="Generate an executive JORC/SAMREC technical prospect appraisal for this target.">📋 JORC Prospectus</button>
                <button class="ga-chip" data-q="Assess structural fault risk, rock competence, and vertical displacement near this target.">⚠️ Fault Risk</button>
                <button class="ga-chip" data-q="Analyze subsurface MSZ borehole depth, oxide vs sulphide transition, and 10-PGE prospects.">💎 Borehole & PGEs</button>
            </div>
            <div class="ga-messages" id="ga-messages">
                <div class="ga-msg assistant">Click any claim or point on the map, or ask a question below. I query live PostGIS boreholes, faults, and resource blocks to appraise prospectivity and record inquiries.</div>
            </div>
            <form class="ga-input-row" id="ga-form">
                <input id="ga-input" type="text" placeholder="Ask about grade, faults, depth, or prospects..." required />
                <button type="submit">Analyze</button>
            </form>
        `;

        document.body.appendChild(fab);
        document.body.appendChild(drawer);

        fab.addEventListener("click", () => drawer.classList.toggle("hidden"));
        document.getElementById("ga-close-btn").addEventListener("click", () => drawer.classList.add("hidden"));
        document.getElementById("ga-config-btn").addEventListener("click", () => {
            const current = window.NMIH_API ? window.NMIH_API.getBase() : "";
            const next = window.prompt("Enter FastAPI + PostGIS Backend URL (leave blank for default):", current);
            if (next !== null && window.NMIH_API) {
                window.NMIH_API.setBase(next);
            }
        });

        drawer.querySelectorAll(".ga-chip").forEach(btn => {
            btn.addEventListener("click", () => runAdvisorQuery(btn.getAttribute("data-q")));
        });

        document.getElementById("ga-form").addEventListener("submit", (e) => {
            e.preventDefault();
            const input = document.getElementById("ga-input");
            const q = input.value.trim();
            if (!q) return;
            input.value = "";
            runAdvisorQuery(q);
        });

        updateDbPill(window.NMIH_API ? window.NMIH_API.status : null);
        window.addEventListener("nmih:backend-status", (e) => updateDbPill(e.detail));

        // Hook Leaflet map clicks to update target coordinates automatically
        const hookMap = setInterval(() => {
            if (window.map && typeof window.map.on === "function") {
                clearInterval(hookMap);
                window.map.on("click", (ev) => {
                    setTarget("Map Target (" + ev.latlng.lat.toFixed(4) + ", " + ev.latlng.lng.toFixed(4) + ")", ev.latlng.lat, ev.latlng.lng);
                });
            }
        }, 800);
    }

    function updateDbPill(status) {
        const pill = document.getElementById("ga-db-pill");
        if (!pill || !status) return;
        if (status.connected) {
            pill.className = "ga-db-pill";
            pill.textContent = `PostGIS Live (${status.boreholes || 0} BH)`;
        } else if (status.apiOnline) {
            pill.className = "ga-db-pill offline";
            pill.textContent = "API Online (DB Unset)";
        } else {
            pill.className = "ga-db-pill offline";
            pill.textContent = "Backend Offline";
        }
    }

    function setTarget(name, lat, lng) {
        activeTarget = { name, lat: Number(lat), lng: Number(lng) };
        const lbl = document.getElementById("ga-target-label");
        const coords = document.getElementById("ga-coords-label");
        if (lbl) lbl.textContent = `📍 ${activeTarget.name}`;
        if (coords) coords.textContent = `${activeTarget.lat.toFixed(4)}, ${activeTarget.lng.toFixed(4)}`;
    }

    function appendMessage(role, text) {
        const box = document.getElementById("ga-messages");
        if (!box) return null;
        const div = document.createElement("div");
        div.className = `ga-msg ${role}`;
        div.textContent = text;
        box.appendChild(div);
        box.scrollTop = box.scrollHeight;
        return div;
    }

    async function runAdvisorQuery(question) {
        appendMessage("user", question);
        const loading = appendMessage("assistant", "Querying PostgreSQL/PostGIS spatial buffers & analyzing target...");
        try {
            const res = await fetch("/api/ai/advisor", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    target_name: activeTarget.name,
                    lat: activeTarget.lat,
                    lng: activeTarget.lng,
                    radius_m: 2500,
                    question
                })
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || `HTTP ${res.status}`);
            }
            const data = await res.json();
            if (loading) {
                loading.textContent = `${data.appraisal}\n\n[Model: ${data.model_used} | Audit ID: ${data.inquiry_id}]`;
            }
        } catch (e) {
            if (loading) {
                loading.textContent = `Cannot reach live PostGIS Advisor (${e.message}). Start FastAPI + PostgreSQL or configure your live API URL via the ⚙️ button.`;
            }
        }
    }

    window.setGeologicalAdvisorTarget = setTarget;
    window.addEventListener("DOMContentLoaded", mountAdvisorUI);
})();
