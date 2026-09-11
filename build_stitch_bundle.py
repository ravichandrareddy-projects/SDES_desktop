import os
import re

stitch_dir = "/home/valtooy/sdes/stitch_sdes_focus_execution_ecosystem"

screens = [
    ("sdes_01._startup_splash_screen", "01. Startup Splash Screen", "view-splash"),
    ("sdes_02._today_execution_layer", "02. Today Execution Layer", "view-today"),
    ("sdes_03._schedule_execution_timeline", "03. Schedule Execution Timeline", "view-schedule"),
    ("sdes_04._focus_mode_execution_environment", "04. Focus Mode Environment", "view-focus"),
    ("sdes_05._break_mode_controlled_recovery", "05. Break Mode Recovery", "view-break"),
    ("sdes_06._app_restrictions", "06. App Restrictions & Rules", "view-app-restrictions"),
    ("sdes_07._reminders_alarms", "07. Reminders & Alarms", "view-reminders"),
    ("sdes_08._alarm_configuration", "08. Alarm Configuration", "view-alarm-config"),
    ("sdes_09._notification_style", "09. Notification Style Settings", "view-notification-style"),
    ("sdes_10._schedule_detail", "10. Schedule Detail View", "view-schedule-detail"),
    ("sdes_11._quick_add", "11. Quick Add AI Enforcer", "view-quick-add"),
    ("sdes_12._create_with_ai", "12. Create with AI Compiler", "view-create-ai"),
    ("sdes_13._devices_sync", "13. Devices & Sync Nodes", "view-devices-sync"),
    ("sdes_14._settings_permissions", "14. Settings & Permissions", "view-settings-permissions"),
    ("sdes_15._app_blocked_interception", "15. App Blocked Interception", "view-app-blocked"),
    ("sdes_connection_center", "16. Connection Center Host", "view-connection-center")
]

styles_set = set()
view_sections = []

for folder, title, view_id in screens:
    p = os.path.join(stitch_dir, folder, "code.html")
    with open(p, "r", encoding="utf-8") as f:
        html = f.read()
    
    # Extract styles
    for st in re.findall(r"<style[^>]*>(.*?)</style>", html, re.DOTALL):
        styles_set.add(st.strip())
        
    # Extract body content
    match = re.search(r"<body[^>]*>(.*?)</body>", html, re.DOTALL)
    body = match.group(1) if match else html

    # Clean outer device frame constraints so they fit natively into Webview container
    body = re.sub(r"max-w-\[393px\]", "w-full", body)
    body = re.sub(r"max-w-md", "w-full", body)
    body = re.sub(r"max-w-\[420px\]", "w-full", body)
    body = re.sub(r"h-\[852px\]", "min-h-screen", body)
    body = re.sub(r"h-\[870px\]", "min-h-screen", body)
    body = re.sub(r"max-h-\[890px\]", "", body)
    body = re.sub(r"max-h-\[900px\]", "", body)
    body = re.sub(r"sm:rounded-\[44px\]", "", body)
    body = re.sub(r"rounded-\[44px\]", "", body)
    body = re.sub(r"border border-slate-800/80", "", body)

    hidden_cls = "" if view_id == "view-today" else "hidden"

    view_sections.append(f"""
    <!-- ========================================== -->
    <!-- SCREEN: {title} ({view_id}) -->
    <!-- ========================================== -->
    <div id="{view_id}" class="stitch-view-page {hidden_cls} w-full min-h-screen pb-24">
      {body}
    </div>
    """)

combined_styles = "\n".join(styles_set)
combined_views = "\n".join(view_sections)

full_html = f"""<!DOCTYPE html>
<html class="dark h-full bg-[#07090E]" lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
  <title>SDES Mobile Ecosystem - All 16 Stitch Screens</title>
  <script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin=""/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&family=Space+Grotesk:wght@500;600;700&family=Orbitron:wght@700;800;900&display=swap" rel="stylesheet"/>
  
  <script>
    tailwind.config = {{
      darkMode: "class",
      theme: {{
        extend: {{
          colors: {{
            midnight: "#0B0E14",
            sdes: {{
              bg: "#07090E",
              surface: "rgba(15, 23, 42, 0.65)",
              border: "rgba(139, 92, 246, 0.22)",
              cyan: "#06B6D4",
              cyanGlow: "rgba(6, 182, 212, 0.4)",
              violet: "#8B5CF6",
              violetDark: "#6D28D9",
              emerald: "#10B981",
              crimson: "#EF4444",
              amber: "#F59E0B",
              steel: "#94A3B8",
              muted: "#64748B",
              darkcard: "#101520"
            }}
          }},
          fontFamily: {{
            sans: ["Inter", "sans-serif"],
            mono: ["JetBrains Mono", "monospace"],
            display: ["Space Grotesk", "sans-serif"],
            tech: ["Orbitron", "sans-serif"]
          }}
        }}
      }}
    }};
  </script>

  <style>
    body {{
      background-color: #07090E;
      color: #F8FAFC;
      font-family: "Inter", sans-serif;
      overflow-x: hidden;
    }}
    {combined_styles}
    
    .nav-drawer-item {{
      transition: all 0.2s ease;
    }}
    .nav-drawer-item.active {{
      background: rgba(6, 182, 212, 0.15);
      border-left: 3px solid #06B6D4;
      color: #38BDF8;
    }}
  </style>
</head>
<body class="bg-[#07090E] min-h-screen relative select-none">

  <!-- Ambient Light Backdrop -->
  <div class="cosmic-aurora"></div>

  <!-- Top Sticky Navigation Control Drawer Trigger -->
  <div class="fixed top-0 left-0 right-0 z-50 bg-[#0B0E14]/90 backdrop-blur-md border-b border-slate-800 px-4 py-2 flex items-center justify-between shadow-xl">
    <div class="flex items-center space-x-2">
      <button onclick="toggleScreenMenu()" class="p-2 rounded-xl bg-slate-900 border border-slate-700 text-cyan-400 font-bold flex items-center gap-1.5 text-xs font-mono">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" stroke-width="2" stroke-linecap="round"/></svg>
        ALL 16 STITCH SCREENS
      </button>
      <span class="text-xs font-mono font-bold text-slate-300 truncate max-w-[150px]" id="currentScreenTitle">02. Today Execution</span>
    </div>
    <div class="flex items-center space-x-2">
      <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/30 text-emerald-400" id="syncStatusBadge">SYNCED</span>
    </div>
  </div>

  <!-- Screen Switcher Drawer Overlay -->
  <div id="screenMenuDrawer" class="fixed inset-0 z-50 bg-black/80 backdrop-blur-lg hidden flex flex-col justify-end">
    <div class="bg-[#0D121F] border-t border-slate-700 rounded-t-3xl p-5 max-h-[80vh] flex flex-col space-y-4">
      <div class="flex items-center justify-between border-b border-slate-800 pb-3">
        <h2 class="text-base font-bold font-display text-white uppercase tracking-wider">All 16 Stitch Ecosystem Screens</h2>
        <button onclick="toggleScreenMenu()" class="p-2 rounded-full bg-slate-800 text-slate-300">✕</button>
      </div>

      <div class="overflow-y-auto space-y-1.5 pr-1" id="screenMenuList">
        <!-- Javascript populates all 16 screens -->
      </div>
    </div>
  </div>

  <!-- Main View Container (Contains all 16 Stitch Screens) -->
  <main class="pt-14">
    {combined_views}
  </main>

  <!-- Bottom Quick Tab Bar Switcher -->
  <nav class="fixed bottom-0 left-0 right-0 z-40 bg-[#0B0E14]/95 backdrop-blur-md border-t border-slate-800/80 px-2 py-2 flex justify-around items-center">
    <button onclick="showScreen('view-today', '02. Today Execution')" class="flex flex-col items-center text-cyan-400 py-1" id="tab-today">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 00-1-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" stroke-width="2" stroke-linecap="round"/></svg>
      <span class="text-[9px] font-mono mt-0.5 font-bold">Today</span>
    </button>
    <button onclick="showScreen('view-schedule', '03. Schedule Timeline')" class="flex flex-col items-center text-slate-400 py-1" id="tab-schedule">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" stroke-width="2" stroke-linecap="round"/></svg>
      <span class="text-[9px] font-mono mt-0.5">Timeline</span>
    </button>
    <button onclick="showScreen('view-focus', '04. Focus Environment')" class="flex flex-col items-center text-slate-400 py-1" id="tab-focus">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" stroke-width="2" stroke-linecap="round"/></svg>
      <span class="text-[9px] font-mono mt-0.5">Focus</span>
    </button>
    <button onclick="showScreen('view-app-restrictions', '06. App Restrictions')" class="flex flex-col items-center text-slate-400 py-1" id="tab-apps">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" stroke-width="2" stroke-linecap="round"/></svg>
      <span class="text-[9px] font-mono mt-0.5">Apps</span>
    </button>
    <button onclick="toggleScreenMenu()" class="flex flex-col items-center text-violet-400 py-1">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" stroke-width="2" stroke-linecap="round"/></svg>
      <span class="text-[9px] font-mono mt-0.5 font-bold">All 16</span>
    </button>
  </nav>

  <script>
    const allScreens = [
      {{ id: "view-splash", title: "01. Startup Splash Screen" }},
      {{ id: "view-today", title: "02. Today Execution Layer" }},
      {{ id: "view-schedule", title: "03. Schedule Execution Timeline" }},
      {{ id: "view-focus", title: "04. Focus Mode Environment" }},
      {{ id: "view-break", title: "05. Break Mode Recovery" }},
      {{ id: "view-app-restrictions", title: "06. App Restrictions & Rules" }},
      {{ id: "view-reminders", title: "07. Reminders & Alarms" }},
      {{ id: "view-alarm-config", title: "08. Alarm Configuration" }},
      {{ id: "view-notification-style", title: "09. Notification Style Settings" }},
      {{ id: "view-schedule-detail", title: "10. Schedule Detail View" }},
      {{ id: "view-quick-add", title: "11. Quick Add AI Enforcer" }},
      {{ id: "view-create-ai", title: "12. Create with AI Compiler" }},
      {{ id: "view-devices-sync", title: "13. Devices & Sync Nodes" }},
      {{ id: "view-settings-permissions", title: "14. Settings & Permissions" }},
      {{ id: "view-app-blocked", title: "15. App Blocked Interception" }},
      {{ id: "view-connection-center", title: "16. Connection Center Host" }}
    ];

    function populateDrawer() {{
      const container = document.getElementById("screenMenuList");
      container.innerHTML = "";
      allScreens.forEach(sc => {{
        const btn = document.createElement("button");
        btn.className = "w-full text-left p-3 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/40 text-xs font-mono font-semibold text-slate-200 flex items-center justify-between nav-drawer-item";
        btn.innerHTML = `<span>${{sc.title}}</span> <span class="text-cyan-400">→</span>`;
        btn.onclick = () => {{
          showScreen(sc.id, sc.title);
          toggleScreenMenu();
        }};
        container.appendChild(btn);
      }});
    }}

    function toggleScreenMenu() {{
      const drawer = document.getElementById("screenMenuDrawer");
      drawer.classList.toggle("hidden");
    }}

    function showScreen(screenId, titleName) {{
      document.querySelectorAll(".stitch-view-page").forEach(el => el.classList.add("hidden"));
      const target = document.getElementById(screenId);
      if (target) {{
        target.classList.remove("hidden");
        window.scrollTo(0, 0);
      }}
      document.getElementById("currentScreenTitle").innerText = titleName || screenId;
    }}

    window.setNativeSyncStatus = function(connected) {{
      const badge = document.getElementById("syncStatusBadge");
      if (connected) {{
        badge.innerText = "SYNCED (PC ONLINE)";
        badge.className = "text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/30 text-emerald-400";
      }} else {{
        badge.innerText = "OFFLINE (RETRYING)";
        badge.className = "text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-red-950/80 border border-red-500/30 text-red-400";
      }}
    }};

    document.addEventListener("DOMContentLoaded", () => {{
      populateDrawer();
    }});
  </script>
</body>
</html>
"""

out_file = "/home/valtooy/sdes/sdes-mobile-app/app/src/main/assets/www/index.html"
with open(out_file, "w", encoding="utf-8") as out_fp:
    out_fp.write(full_html)

print("SUCCESS: Combined all 16 Stitch HTML files into assets/www/index.html! Total size:", len(full_html), "bytes")
