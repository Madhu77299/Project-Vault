import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useAuth, useProjects, usePatterns, useTeamMembers, useFacultyReviews, useAdminUsers, useAdminActions, submitProject, useProjectVersions, submitProjectVersion, updateProfileDisplayName, inviteTeamMember, getInviteRequirements, saveFacultyReview, updateWorkspaceUserRole } from "@/hooks/useProjects";

/* ═══════════════════════════════════════════════════════════════
   STATIC CONFIG (not data - just display metadata)
═══════════════════════════════════════════════════════════════ */
const CLUSTER_META = {
  web:        { color:"#22d3ee", bg:"#083344", label:"Web Development" },
  ml:         { color:"#a78bfa", bg:"#2e1065", label:"Machine Learning" },
  cyber:      { color:"#f87171", bg:"#450a0a", label:"Cybersecurity" },
  cloud:      { color:"#60a5fa", bg:"#172554", label:"Cloud Computing" },
  mobile:     { color:"#fbbf24", bg:"#451a03", label:"Mobile Apps" },
  iot:        { color:"#34d399", bg:"#052e16", label:"IoT" },
  data:       { color:"#38bdf8", bg:"#082f49", label:"Data Engineering" },
  blockchain: { color:"#fb7185", bg:"#4c0519", label:"Blockchain" },
};
const CLUSTER_FALLBACK = { color:"#94a3b8", bg:"#1e293b", label:"Other" };
const getCluster = (k) => CLUSTER_META[k] || { ...CLUSTER_FALLBACK, label: k || "Other" };
const SUBMISSION_DOMAIN_OPTIONS = ["web", "ml", "cyber", "cloud", "mobile", "iot", "data", "blockchain"];
const matchesProjectSearch = (project, query) => {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return true;

  const domainKey = String(project?.cluster || "").toLowerCase();
  const domainLabel = getCluster(domainKey).label.toLowerCase();
  const haystack = [
    project?.title,
    project?.team,
    project?.motivation,
    project?.approach,
    project?.challenges,
    project?.tips,
    domainKey,
    domainLabel,
    ...(project?.tags || []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return haystack.includes(needle);
};

const OUTCOME_META = {
  deployed: { color:"#34d399", label:"Deployed",  icon:"✓" },
  prototype:{ color:"#60a5fa", label:"Prototype",  icon:"◎" },
  concept:  { color:"#94a3b8", label:"Concept",    icon:"◇" },
  stalled:  { color:"#f87171", label:"Stalled",    icon:"✕" },
  blocked:  { color:"#fbbf24", label:"Blocked",    icon:"⚑" },
};

/* ═══════════════════════════════════════════════════════════════
   GLOBAL STYLES
═══════════════════════════════════════════════════════════════ */
const G = () => (
  <style>{`
    *{box-sizing:border-box;margin:0;padding:0;font-family:'Times New Roman',Times,serif !important}
    body{background:#0f1728;font-size:20px;line-height:1.6}
    ::-webkit-scrollbar{width:5px;height:5px}
    ::-webkit-scrollbar-track{background:#0f1728}
    ::-webkit-scrollbar-thumb{background:#1e293b;border-radius:3px}
    input,textarea,select{outline:none;font-family:inherit}
    button{font-family:inherit;cursor:pointer}
    ::placeholder{color:#334155}

    .btn-primary{background:#22d3ee;color:#04070d;border:none;padding:11px 24px;border-radius:7px;font-family:'Times New Roman',Times,serif;font-weight:700;font-size:15px;letter-spacing:.02em;transition:all .2s;cursor:pointer}
    .btn-primary:hover{background:#06b6d4;box-shadow:0 6px 24px #22d3ee30;transform:translateY(-1px)}
    .btn-ghost{background:none;color:#94a3b8;border:1px solid #1e293b;padding:11px 24px;border-radius:7px;font-family:'Times New Roman',Times,serif;font-weight:600;font-size:15px;transition:all .2s;cursor:pointer}
    .btn-ghost:hover{border-color:#22d3ee55;color:#22d3ee}
    .btn-sm{padding:7px 16px;font-size:14px;border-radius:5px}

    .card{background:#111b2d;border:1px solid #1f314b;border-radius:12px}
    .card:hover{border-color:#1e3a5f}

    .inp{background:#0f1728;border:1px solid #1f314b;border-radius:7px;padding:11px 14px;color:#e2e8f0;font-family:'Times New Roman',Times,serif;font-size:14px;width:100%;transition:border-color .2s}
    .inp:focus{border-color:#22d3ee55}

    .tag{display:inline-flex;align-items:center;padding:3px 9px;border-radius:4px;font-size:12px;font-family:'Times New Roman',Times,serif;letter-spacing:.06em;margin:2px}

    .nav-item{background:none;border:none;color:#ffffff;padding:8px 14px;border-radius:6px;font-size:14px;font-weight:500;letter-spacing:.04em;transition:all .2s;display:flex;align-items:center;gap:8px;width:100%;text-align:left}
    .nav-item:hover{color:#e2e8f0;background:#111b2d}
    .nav-item.active{color:#22d3ee;background:#22d3ee12;border-left:2px solid #22d3ee}

    .stat-card{background:#111b2d;border:1px solid #1f314b;border-radius:10px;padding:20px 24px}

    @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
    @keyframes fadeIn{from{opacity:0}to{opacity:1}}
    @keyframes spin{to{transform:rotate(360deg)}}
    @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
    @keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
    @keyframes ring{0%{transform:scale(1);opacity:.5}100%{transform:scale(2.2);opacity:0}}
    @keyframes slideIn{from{transform:translateX(20px);opacity:0}to{transform:translateX(0);opacity:1}}
    @keyframes glow{0%,100%{box-shadow:0 0 12px #22d3ee22}50%{box-shadow:0 0 28px #22d3ee44}}

    .fade-up{animation:fadeUp .5s ease forwards}
    .fade-in{animation:fadeIn .4s ease forwards}
    .slide-in{animation:slideIn .35s ease forwards}

    .shimmer{background:linear-gradient(90deg,#111b2d 25%,#1b2a42 50%,#111b2d 75%);background-size:200%;animation:shimmer 1.8s infinite}
    @keyframes shimmer{0%{background-position:200%}100%{background-position:-200%}}

    .node-g{cursor:pointer;transition:opacity .2s}
    .node-g:hover .node-ring{opacity:.4!important}

    .feat-card{background:#111b2d;border:1px solid #1f314b;border-radius:12px;padding:28px;transition:all .3s;position:relative;overflow:hidden}
    .feat-card::before{content:'';position:absolute;inset:0;background:radial-gradient(circle at 0 0,#22d3ee06 0%,transparent 60%);opacity:0;transition:opacity .3s}
    .feat-card:hover{border-color:#22d3ee33;transform:translateY(-2px)}
    .feat-card:hover::before{opacity:1}

    /* ─── Responsive utility classes ─── */
    .r-grid-4{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
    .r-grid-2{display:grid;grid-template-columns:1fr 1fr;gap:16px}
    .r-grid-sidebar{display:grid;grid-template-columns:1fr 360px;gap:24px}
    .r-grid-3col{display:grid;grid-template-columns:1fr auto 1fr;gap:20px;align-items:center}
    .r-flex-row{display:flex;gap:10px;flex-wrap:wrap}
    .r-page{padding:36px 40px}
    .r-hide-mobile{display:flex}
    .r-show-mobile{display:none}
    .r-nav-links{display:flex;gap:4px}
    .r-nav-actions{display:flex;gap:10px;align-items:center}
    .r-landing-nav{padding:0 48px}
    .r-footer{padding:40px 48px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px}
    .r-hero-stats{display:flex;max-width:600px;margin:0 auto}
    .r-problem-grid{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:center}
    .r-modal-pad{padding:32px 36px}
    .r-metrics-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
    .r-step-row{display:flex;gap:40px;padding:36px 0;align-items:flex-start}
    .r-step-num{font-size:52px}
    .r-cta-pad{padding:72px 48px}
    .r-rebuild-row{display:flex;gap:0;align-items:stretch}
    .r-sidebar{width:220px;position:fixed;height:100vh;z-index:100;display:flex;flex-direction:column;border-right:1px solid #1f314b;background:#101a2c}
    .r-main{flex:1;margin-left:220px;overflow:auto}
    .r-hamburger{display:none;background:none;border:none;color:#e2e8f0;font-size:24px;cursor:pointer;padding:8px}
    .r-sidebar-overlay{display:none}
    .r-invite-row{display:flex;gap:12px}
    .r-version-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .r-legend-cluster{margin-left:auto;display:flex;gap:12px;flex-wrap:wrap}

    /* Soften frequently reused inline backgrounds/borders without rewriting every component */
    [style*="background:#04070d"]{background:#0f1728 !important}
    [style*="background:#080d17"]{background:#111b2d !important}
    [style*="#04070dee"]{background:#0f1728ee !important}
    [style*="border:1px solid #0f1929"]{border:1px solid #1f314b !important}

    /* Make small-size text white for better readability */
    [style*="font-size:9px"],
    [style*="font-size: 9px"],
    [style*="font-size:10px"],
    [style*="font-size: 10px"],
    [style*="font-size:11px"],
    [style*="font-size: 11px"],
    [style*="font-size:12px"],
    [style*="font-size: 12px"]{
      color:#ffffff !important;
    }

    @media(max-width:1024px){
      .r-grid-4{grid-template-columns:repeat(2,1fr)}
      .r-grid-sidebar{grid-template-columns:1fr}
      .r-legend-cluster{margin-left:0;margin-top:8px}
    }

    @media(max-width:768px){
      .r-grid-4{grid-template-columns:1fr 1fr}
      .r-grid-2{grid-template-columns:1fr}
      .r-grid-sidebar{grid-template-columns:1fr}
      .r-grid-3col{grid-template-columns:1fr}
      .r-page{padding:20px 16px}
      .r-hide-mobile{display:none!important}
      .r-show-mobile{display:flex!important}
      .r-nav-links{display:none}
      .r-nav-actions{display:none}
      .r-landing-nav{padding:0 16px}
      .r-footer{padding:24px 16px;flex-direction:column;text-align:center}
      .r-hero-stats{flex-direction:column}
      .r-hero-stats>div{border-right:none!important;border-bottom:1px solid #0f1929}
      .r-hero-stats>div:last-child{border-bottom:none}
      .r-problem-grid{grid-template-columns:1fr;gap:24px}
      .r-modal-pad{padding:20px 16px}
      .r-metrics-grid{grid-template-columns:1fr 1fr}
      .r-step-row{flex-direction:column;gap:12px;padding:24px 0}
      .r-step-num{font-size:36px}
      .r-cta-pad{padding:40px 20px}
      .r-rebuild-row{flex-wrap:wrap}
      .r-rebuild-row>div{flex:1 1 60px!important;min-width:60px}
      .r-sidebar{transform:translateX(-100%);transition:transform .3s ease;z-index:200}
      .r-sidebar.open{transform:translateX(0)}
      .r-main{margin-left:0;padding-top:56px}
      .r-hamburger{display:block!important}
      .r-sidebar-overlay.open{display:block;position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:199}
      .r-invite-row{flex-direction:column}
      .r-invite-row .inp{width:100%!important}
      .r-invite-row select{width:100%!important}
      .r-version-grid{grid-template-columns:1fr}
      .r-legend-cluster{margin-left:0}
      .feat-card{padding:20px}
    }

    @media(max-width:480px){
      .r-grid-4{grid-template-columns:1fr}
      .r-metrics-grid{grid-template-columns:1fr}
      .btn-primary{padding:10px 18px;font-size:12px}
      .btn-ghost{padding:10px 18px;font-size:12px}
    }
  `}</style>
);

/* ═══════════════════════════════════════════════════════════════
   SHARED COMPONENTS
═══════════════════════════════════════════════════════════════ */
const Badge = ({ children, color = "#22d3ee", style = {} }) => (
  <span style={{ display:"inline-flex", alignItems:"center", gap:4, padding:"3px 9px", borderRadius:4, background:`${color}15`, color, border:`1px solid ${color}33`, fontSize:10, fontFamily:"'JetBrains Mono',monospace", letterSpacing:".08em", ...style }}>
    {children}
  </span>
);

const Spinner = () => (
  <div style={{ width:18, height:18, borderRadius:"50%", border:"2px solid #1e293b", borderTopColor:"#22d3ee", animation:"spin .7s linear infinite" }} />
);

const Avatar = ({ name, size = 32 }) => {
  const initials = name.split(" ").map(w => w[0]).join("").slice(0,2);
  const colors = ["#22d3ee","#818cf8","#34d399","#f472b6","#fbbf24","#fb923c"];
  const color = colors[name.charCodeAt(0) % colors.length];
  return (
    <div style={{ width:size, height:size, borderRadius:"50%", background:`${color}22`, border:`1px solid ${color}44`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:size*0.35, color, fontWeight:700, fontFamily:"'Outfit',sans-serif", flexShrink:0 }}>
      {initials}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   LANDING PAGE
═══════════════════════════════════════════════════════════════ */
const STATS = [
  { v: "1,200+", l: "Projects Archived" },
  { v: "98%", l: "Reuse Rate" },
  { v: "45+", l: "Departments" },
];

const FEATURES = [
  { icon: "🔍", title: "Smart Search", desc: "Find past projects by keyword, tag, or technology stack in seconds." },
  { icon: "🧬", title: "Idea Graph", desc: "Visualize how projects connect, overlap, and evolve across semesters." },
  { icon: "📦", title: "Version History", desc: "Track how the same concept was rebuilt and improved year after year." },
  { icon: "👥", title: "Team Profiles", desc: "See who built what and connect with alumni for mentorship." },
  { icon: "🏷️", title: "Auto-Tagging", desc: "AI-powered categorization keeps the archive organized effortlessly." },
  { icon: "📊", title: "Analytics", desc: "Department-level insights on project trends, gaps, and opportunities." },
];

const TESTIMONIALS = [
  { q: "This platform saved our team weeks of research. We found three related projects and built on their approaches.", name: "Priya Sharma", role: "CS Final Year, 2025" },
  { q: "Being able to see what worked and what didn't from previous teams was incredibly valuable for our capstone.", name: "Rahul Mehta", role: "IT Department, 2024" },
  { q: "The idea graph helped us discover connections between projects we never would have found otherwise.", name: "Ananya Patel", role: "Faculty Advisor" },
];

const Landing = ({ onLogin }) => {
  const [scrollY, setScrollY] = useState(0);
  const [activeTest, setActiveTest] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);
  const featuresRef = useRef(null);
  const howItWorksRef = useRef(null);
  const forFacultyRef = useRef(null);

  const navItems = [
    { label: "Features", key: "features" },
    { label: "How It Works", key: "how" },
    { label: "For Faculty", key: "faculty" },
  ];

  const scrollToSection = (key) => {
    const map = {
      features: featuresRef,
      how: howItWorksRef,
      faculty: forFacultyRef,
    };
    const targetRef = map[key];
    if (!targetRef?.current) return;

    const offset = 76; // fixed navbar height + breathing room
    const top = targetRef.current.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top, behavior: "smooth" });
    setMobileMenu(false);
  };

  useEffect(() => {
    const s = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", s);
    const t = setInterval(() => setActiveTest(p => (p+1)%3), 4500);
    return () => { window.removeEventListener("scroll", s); clearInterval(t); };
  }, []);

  return (
    <div style={{ fontFamily:"'Outfit',sans-serif", background:"#04070d", color:"#e2e8f0", overflowX:"hidden" }}>
      {/* NAVBAR */}
      <nav className="r-landing-nav" style={{ position:"fixed", top:0, left:0, right:0, zIndex:200, height:64, display:"flex", alignItems:"center", justifyContent:"space-between", background: scrollY>40 ? "#04070dee" : "transparent", backdropFilter: scrollY>40 ? "blur(16px)" : "none", borderBottom: scrollY>40 ? "1px solid #0f1929" : "1px solid transparent", transition:"all .3s" }}>
        <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:22, fontWeight:900, letterSpacing:"-.03em", color:"#f8fafc" }}>
          <span style={{ color:"#22d3ee" }}>Project</span>Vault
        </div>
        <div className="r-nav-links">
          {navItems.map((item) => (
            <button key={item.key} style={{ background:"none", border:"none", color:"#f8fafc", padding:"8px 16px", borderRadius:6, fontSize:13, fontWeight:500, cursor:"pointer", transition:"color .15s" }}
              onClick={() => scrollToSection(item.key)}
              onMouseEnter={e => e.target.style.color="#ffffff"} onMouseLeave={e => e.target.style.color="#f8fafc"}>{item.label}</button>
          ))}
        </div>
        <div className="r-nav-actions">
          <button className="btn-ghost btn-sm" onClick={onLogin}>Sign In</button>
          <button className="btn-primary btn-sm" onClick={onLogin}>Get Started Free →</button>
        </div>
        <button className="r-hamburger r-show-mobile" onClick={()=>setMobileMenu(!mobileMenu)} style={{ display:"none" }}>☰</button>
      </nav>

      {/* Mobile menu dropdown */}
      {mobileMenu && (
        <div style={{ position:"fixed", top:64, left:0, right:0, zIndex:199, background:"#06090fee", backdropFilter:"blur(16px)", borderBottom:"1px solid #0f1929", padding:"16px", display:"flex", flexDirection:"column", gap:8 }}>
          {navItems.map((item) => (
            <button key={item.key} onClick={() => scrollToSection(item.key)} style={{ background:"none", border:"none", color:"#f8fafc", padding:"10px 16px", borderRadius:6, fontSize:14, fontWeight:500, cursor:"pointer", textAlign:"left" }}>{item.label}</button>
          ))}
          <div style={{ borderTop:"1px solid #0f1929", paddingTop:12, display:"flex", flexDirection:"column", gap:8 }}>
            <button className="btn-ghost" onClick={()=>{setMobileMenu(false);onLogin();}}>Sign In</button>
            <button className="btn-primary" onClick={()=>{setMobileMenu(false);onLogin();}}>Get Started Free →</button>
          </div>
        </div>
      )}

      {/* HERO */}
      <section style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", padding:"120px 24px 80px", position:"relative", overflow:"hidden" }}>
        {/* Grid bg */}
        <div style={{ position:"absolute", inset:0, backgroundImage:"linear-gradient(#0f192908 1px,transparent 1px),linear-gradient(90deg,#0f192908 1px,transparent 1px)", backgroundSize:"56px 56px" }} />
        {/* Radial glow */}
        <div style={{ position:"absolute", top:"40%", left:"50%", transform:"translate(-50%,-50%)", width:700, height:700, background:"radial-gradient(circle,#22d3ee0a 0%,transparent 65%)" }} />

        {/* Floating nodes decoration */}
        {[{x:"8%",y:"22%",c:"#22d3ee",s:10,d:"0s"},{x:"88%",y:"18%",c:"#818cf8",s:8,d:"1.4s"},{x:"92%",y:"70%",c:"#f472b6",s:12,d:".7s"},{x:"6%",y:"78%",c:"#fbbf24",s:9,d:"2s"},{x:"45%",y:"90%",c:"#34d399",s:7,d:.4}].map((n,i)=>(
          <div key={i} style={{ position:"absolute", left:n.x, top:n.y }}>
            <div style={{ animation:`float 5s ease-in-out infinite`, animationDelay:n.d }}>
              <div style={{ width:n.s, height:n.s, borderRadius:"50%", background:n.c, opacity:.5, position:"relative" }}>
                <div style={{ position:"absolute", inset:-6, borderRadius:"50%", border:`1px solid ${n.c}`, opacity:.2, animation:`ring 3s ease-out infinite`, animationDelay:n.d }} />
              </div>
            </div>
          </div>
        ))}

        <div style={{ maxWidth:820, textAlign:"center", position:"relative", zIndex:2 }}>
          <div className="fade-up" style={{ animationDelay:".0s" }}>
            <span style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"5px 16px", background:"#22d3ee12", border:"1px solid #22d3ee30", borderRadius:20, fontSize:11, color:"#22d3ee", letterSpacing:".12em", textTransform:"uppercase", marginBottom:28 }}>
              ✦ Project Memory Platform for Universities
            </span>
          </div>

          <div className="fade-up" style={{ animationDelay:".1s" }}>
            <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:"clamp(48px,8vw,86px)", fontWeight:900, lineHeight:1.0, color:"#f8fafc", marginBottom:24, letterSpacing:"-.04em" }}>
              Stop rebuilding.<br/>
              <span style={{ color:"#22d3ee" }}>Start extending.</span>
            </h1>
          </div>

          <div className="fade-up" style={{ animationDelay:".2s" }}>
            <p style={{ fontSize:"clamp(15px,2vw,19px)", color:"#64748b", lineHeight:1.8, maxWidth:580, margin:"0 auto 44px", fontWeight:400 }}>
              ProjectVault captures every student project, finds the connections, and shows the next team exactly what was already built — so they can go further, faster.
            </p>
          </div>

          <div className="fade-up" style={{ animationDelay:".3s", display:"flex", gap:14, justifyContent:"center", flexWrap:"wrap", marginBottom:64 }}>
            <button className="btn-primary" onClick={onLogin} style={{ fontSize:15, padding:"14px 32px" }}>Get Started Free →</button>
            <button className="btn-ghost" onClick={onLogin} style={{ fontSize:15, padding:"14px 32px" }}>View Live Demo</button>
          </div>

          {/* Stats bar */}
          <div className="fade-up r-hero-stats" style={{ animationDelay:".4s", background:"#080d17", border:"1px solid #0f1929", borderRadius:14, overflow:"hidden" }}>
            {STATS.map((s,i) => (
              <div key={i} style={{ flex:1, padding:"22px 18px", borderRight: i<2 ? "1px solid #0f1929" : "none", textAlign:"center" }}>
                <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:32, fontWeight:900, color:"#22d3ee", lineHeight:1 }}>{s.v}</div>
                <div style={{ fontSize:11, color:"#475569", marginTop:6, lineHeight:1.5, fontFamily:"'JetBrains Mono',monospace" }}>{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PROBLEM STATEMENT */}
      <section style={{ padding:"80px 24px", background:"#06090f" }}>
        <div className="r-problem-grid" style={{ maxWidth:900, margin:"0 auto" }}>
          <div>
            <div style={{ fontSize:11, color:"#22d3ee", letterSpacing:".15em", textTransform:"uppercase", marginBottom:14, fontFamily:"'JetBrains Mono',monospace" }}>The Problem</div>
            <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:"clamp(26px,4vw,38px)", fontWeight:800, color:"#f8fafc", lineHeight:1.2, marginBottom:20, letterSpacing:"-.03em" }}>
              Ideas aren't the problem.<br/>Memory is.
            </h2>
            <p style={{ fontSize:14, color:"#64748b", lineHeight:1.9 }}>
              Projects end. Reports disappear into folders named <span style={{ fontFamily:"'JetBrains Mono',monospace", color:"#475569", fontSize:12 }}>final_v3_latest_really_final.zip</span>. The next team starts from version 1.0 — again.
            </p>
            <p style={{ fontSize:14, color:"#64748b", lineHeight:1.9, marginTop:12 }}>
              We studied 4 years of student projects across 5 universities. The same ideas keep appearing. The same mistakes keep being made. The same prototypes keep being abandoned.
            </p>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            {[["↻","Study Room Booking","Rebuilt 4 years in a row","#f87171"],["⚑","Meal Swap App","Blocked by dining policy (unknown to new teams)","#fbbf24"],["◎","Food Waste Tracker","Prototype complete, never deployed, never found","#60a5fa"]].map(([icon,title,desc,color])=>(
              <div key={title} style={{ background:"#080d17", border:`1px solid ${color}22`, borderRadius:10, padding:"16px 20px", display:"flex", gap:14, alignItems:"flex-start" }}>
                <span style={{ fontSize:20, color, flexShrink:0 }}>{icon}</span>
                <div>
                  <div style={{ fontSize:13, fontWeight:600, color:"#e2e8f0", marginBottom:3 }}>{title}</div>
                  <div style={{ fontSize:11, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section ref={featuresRef} style={{ padding:"100px 24px" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>
          <div style={{ textAlign:"center", marginBottom:64 }}>
            <div style={{ fontSize:11, color:"#22d3ee", letterSpacing:".15em", textTransform:"uppercase", marginBottom:14, fontFamily:"'JetBrains Mono',monospace" }}>What ProjectVault does</div>
            <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:"clamp(28px,4vw,46px)", fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em" }}>Built for university project culture</h2>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))", gap:18 }}>
            {FEATURES.map((f,i) => (
              <div key={i} className="feat-card" style={{ animationDelay:`${i*.08}s` }}>
                <div style={{ fontSize:26, color:"#22d3ee", marginBottom:16 }}>{f.icon}</div>
                <div style={{ fontSize:17, fontWeight:700, color:"#f1f5f9", marginBottom:8, letterSpacing:"-.02em" }}>{f.title}</div>
                <div style={{ fontSize:13, color:"#64748b", lineHeight:1.7 }}>{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section ref={howItWorksRef} style={{ padding:"100px 24px", background:"#06090f" }}>
        <div style={{ maxWidth:800, margin:"0 auto" }}>
          <div style={{ textAlign:"center", marginBottom:64 }}>
            <div style={{ fontSize:11, color:"#22d3ee", letterSpacing:".15em", textTransform:"uppercase", marginBottom:14, fontFamily:"'JetBrains Mono',monospace" }}>How it works</div>
            <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:"clamp(26px,4vw,42px)", fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em" }}>Three steps to institutional memory</h2>
          </div>
          {[{n:"01",t:"Submit",d:"Teams submit their project at semester end — motivation, approach, outcome, codebase link. Takes 10 minutes. ProjectVault handles the rest.",c:"#22d3ee"},{n:"02",t:"Connect",d:"Our AI automatically maps relationships: shared tags, similar motivations, overlapping technologies, failed experiments. The graph builds itself.",c:"#818cf8"},{n:"03",t:"Extend",d:"New teams discover existing work before sprint 1. Fork a stalled prototype. Avoid a known policy wall. Stand on the shoulders of giants.",c:"#34d399"}].map((s,i)=>(
            <div key={i} className="r-step-row" style={{ borderBottom: i<2 ? "1px solid #0f1929" : "none" }}>
              <div style={{ fontFamily:"'Outfit',sans-serif", fontWeight:900, color:s.c, lineHeight:1, flexShrink:0, opacity:.7 }} className="r-step-num">{s.n}</div>
              <div style={{ paddingTop:4 }}>
                <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:22, fontWeight:700, color:"#f8fafc", marginBottom:8, letterSpacing:"-.02em" }}>{s.t}</div>
                <div style={{ fontSize:14, color:"#64748b", lineHeight:1.8 }}>{s.d}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section style={{ padding:"80px 24px" }}>
        <div style={{ maxWidth:680, margin:"0 auto", textAlign:"center" }}>
          <div style={{ fontSize:11, color:"#22d3ee", letterSpacing:".15em", textTransform:"uppercase", marginBottom:40, fontFamily:"'JetBrains Mono',monospace" }}>What people say</div>
          <div style={{ minHeight:180, position:"relative", marginBottom:32 }}>
            {TESTIMONIALS.map((t,i)=>(
              <div key={i} style={{ position: i===0?"relative":"absolute", top:0, left:0, right:0, opacity: activeTest===i?1:0, transition:"opacity .7s ease", pointerEvents: activeTest===i?"auto":"none" }}>
                <div style={{ fontSize:"clamp(15px,2vw,19px)", color:"#cbd5e1", lineHeight:1.8, fontStyle:"italic", marginBottom:24, fontWeight:300 }}>"{t.q}"</div>
                <div style={{ fontSize:14, color:"#22d3ee", fontWeight:600 }}>{t.name}</div>
                <div style={{ fontSize:12, color:"#475569", marginTop:3, fontFamily:"'JetBrains Mono',monospace" }}>{t.role}</div>
              </div>
            ))}
          </div>
          <div style={{ display:"flex", gap:8, justifyContent:"center" }}>
            {TESTIMONIALS.map((_,i)=>(
              <div key={i} onClick={()=>setActiveTest(i)} style={{ width: i===activeTest?28:8, height:8, borderRadius:4, background: i===activeTest?"#22d3ee":"#1e293b", cursor:"pointer", transition:"all .3s" }} />
            ))}
          </div>
        </div>
      </section>

      {/* CTA SECTION */}
      <section ref={forFacultyRef} style={{ padding:"100px 24px", background:"#06090f" }}>
        <div style={{ maxWidth:720, margin:"0 auto", textAlign:"center", background:"#080d17", border:"1px solid #0f1929", borderRadius:20, position:"relative", overflow:"hidden" }} className="r-cta-pad">
          <div style={{ position:"absolute", top:"-30%", left:"50%", transform:"translateX(-50%)", width:500, height:500, background:"radial-gradient(circle,#22d3ee0c 0%,transparent 65%)" }} />
          <div style={{ position:"relative" }}>
            <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:"clamp(26px,4vw,42px)", fontWeight:800, color:"#f8fafc", marginBottom:16, letterSpacing:"-.03em" }}>
              Your university's ideas<br/>deserve to live forever.
            </h2>
            <p style={{ fontSize:15, color:"#64748b", marginBottom:40, lineHeight:1.7 }}>Join institutions using ProjectVault to turn orphaned prototypes into launchpads.</p>
            <div style={{ display:"flex", gap:14, justifyContent:"center", flexWrap:"wrap" }}>
              <button className="btn-primary" onClick={onLogin} style={{ fontSize:15, padding:"14px 32px" }}>Start for Free →</button>
              <button className="btn-ghost" style={{ fontSize:15, padding:"14px 32px" }}>Request Faculty Demo</button>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="r-footer" style={{ borderTop:"1px solid #0f1929" }}>
        <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:20, fontWeight:900, letterSpacing:"-.03em", color:"#1e293b" }}>
          <span style={{ color:"#22d3ee" }}>Project</span>Vault
        </div>
        <div style={{ fontSize:12, color:"#1e293b", fontFamily:"'JetBrains Mono',monospace" }}>© 2025 ProjectVault · Built for universities</div>
        <div style={{ display:"flex", gap:24 }}>
          {["Privacy","Terms","Contact","GitHub"].map(l=>(
            <span key={l} style={{ fontSize:12, color:"#1e293b", cursor:"pointer", transition:"color .15s" }}
              onMouseEnter={e=>e.target.style.color="#22d3ee"} onMouseLeave={e=>e.target.style.color="#1e293b"}>{l}</span>
          ))}
        </div>
      </footer>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   LOGIN PAGE
═══════════════════════════════════════════════════════════════ */
const Login = ({ onSuccess, onBack, authHook }) => {
  const [mode, setMode] = useState("login");
  const [role, setRole] = useState("student");
  const [form, setForm] = useState({ name:"", email:"", password:"", confirm:"" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const handleSubmit = async () => {
    setError("");
    if (!form.email || !form.password) { setError("Please fill in all fields."); return; }
    if (!form.email.includes("@")) { setError("Enter a valid email address."); return; }
    if (mode === "signup" && form.password !== form.confirm) { setError("Passwords do not match."); return; }
    if (mode === "signup" && !form.name) { setError("Please enter your full name."); return; }
    if (form.password.length < 6) { setError("Password must be at least 6 characters."); return; }
    
    setLoading(true);
    
    if (mode === "signup") {
      const { error: signUpError } = await authHook.signUp(form.email, form.password, {
        display_name: form.name,
        role: role,
      });
      setLoading(false);
      if (signUpError) { setError(signUpError.message); return; }
      // signup auto-signs in via token; auth state update handled by useAuth
    } else {
      const { error: signInError } = await authHook.signIn(form.email, form.password);
      setLoading(false);
      if (signInError) { setError(signInError.message); return; }
      // onAuthStateChange will handle the rest
    }
  };

  return (
    <div style={{ fontFamily:"'Outfit',sans-serif", background:"#04070d", minHeight:"100vh", color:"#e2e8f0", display:"flex", flexDirection:"column" }}>
      {/* NAV */}
      <nav style={{ padding:"18px 40px", display:"flex", alignItems:"center", justifyContent:"space-between", borderBottom:"1px solid #0f1929" }}>
        <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:22, fontWeight:900, letterSpacing:"-.03em", color:"#f8fafc", cursor:"pointer" }} onClick={onBack}>
          <span style={{ color:"#22d3ee" }}>Project</span>Vault
        </div>
        <button onClick={onBack} style={{ background:"none", border:"none", color:"#475569", fontSize:13, cursor:"pointer", display:"flex", alignItems:"center", gap:6 }}>
          ← back to home
        </button>
      </nav>

      <div style={{ flex:1, display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
        <div className="fade-up" style={{ width:"100%", maxWidth:440 }}>
          {/* LOGO ICON */}
          <div style={{ textAlign:"center", marginBottom:32 }}>
            <div style={{ width:56, height:56, borderRadius:14, background:"#080d17", border:"1px solid #0f1929", display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 16px", fontSize:24, animation:"glow 3s ease-in-out infinite" }}>◈</div>
            <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:26, fontWeight:800, color:"#f8fafc", letterSpacing:"-.02em" }}>
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p style={{ fontSize:13, color:"#475569", marginTop:5, fontFamily:"'JetBrains Mono',monospace" }}>
              {mode === "login" ? "Sign in to your ProjectVault workspace" : "Join your university's idea network"}
            </p>
          </div>

          <div className="card" style={{ padding:32 }}>
            {/* MODE TOGGLE */}
            <div style={{ display:"flex", background:"#04070d", borderRadius:8, padding:4, marginBottom:24 }}>
              {["login","signup"].map(m=>(
                <button key={m} onClick={()=>{ setMode(m); setError(""); }} style={{ flex:1, padding:"9px", borderRadius:6, border:"none", background: mode===m?"#080d17":"none", color: mode===m?"#f8fafc":"#475569", fontSize:13, fontWeight:mode===m?600:400, transition:"all .2s", cursor:"pointer" }}>
                  {m === "login" ? "Sign In" : "Sign Up"}
                </button>
              ))}
            </div>

            {/* ROLE SELECTOR */}
            {mode === "signup" && (
              <div style={{ marginBottom:22 }}>
                <div style={{ fontSize:10, color:"#475569", letterSpacing:".12em", textTransform:"uppercase", marginBottom:8, fontFamily:"'JetBrains Mono',monospace" }}>I am a</div>
                <div style={{ display:"flex", gap:8 }}>
                  {[["student","🎓"],["faculty","📚"],["admin","⚙"]].map(([r,e])=>(
                    <button key={r} onClick={()=>setRole(r)} style={{ flex:1, padding:"9px 6px", borderRadius:7, border:`1.5px solid ${role===r?"#22d3ee":"#0f1929"}`, background: role===r?"#22d3ee12":"none", color: role===r?"#22d3ee":"#475569", fontSize:12, fontWeight:600, cursor:"pointer", transition:"all .2s", display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
                      <span style={{ fontSize:16 }}>{e}</span>
                      <span style={{ textTransform:"capitalize", fontFamily:"'JetBrains Mono',monospace", fontSize:10 }}>{r}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* FIELDS */}
            {mode === "signup" && (
              <div style={{ marginBottom:16 }}>
                <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Full Name</div>
                <input className="inp" placeholder="Your full name" value={form.name} onChange={e=>setForm(p=>({...p,name:e.target.value}))} />
              </div>
            )}
            <div style={{ marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>University Email</div>
              <input className="inp" type="email" placeholder="you@university.edu" value={form.email} onChange={e=>setForm(p=>({...p,email:e.target.value}))} />
            </div>
            <div style={{ marginBottom: mode==="signup"?16:20 }}>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Password</div>
              <input className="inp" type="password" placeholder="••••••••" value={form.password} onChange={e=>setForm(p=>({...p,password:e.target.value}))} />
            </div>
            {mode === "signup" && (
              <div style={{ marginBottom:20 }}>
                <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Confirm Password</div>
                <input className="inp" type="password" placeholder="••••••••" value={form.confirm} onChange={e=>setForm(p=>({...p,confirm:e.target.value}))} />
              </div>
            )}

            {error && (
              <div style={{ background:"#450a0a", border:"1px solid #f8717133", borderRadius:7, padding:"10px 14px", fontSize:12, color:"#f87171", marginBottom:16, fontFamily:"'JetBrains Mono',monospace" }}>{error}</div>
            )}

            <button className="btn-primary" onClick={handleSubmit} disabled={loading} style={{ width:"100%", padding:14, fontSize:14, display:"flex", alignItems:"center", justifyContent:"center", gap:8, opacity: loading?.8:1 }}>
              {loading ? <><Spinner /> Authenticating...</> : mode==="login" ? "Sign In →" : "Create Account →"}
            </button>

            {mode === "login" && (
              <div style={{ textAlign:"center", marginTop:16, fontSize:12, color:"#334155" }}>
                Forgot password? <span style={{ color:"#22d3ee", cursor:"pointer" }}>Reset it</span>
              </div>
            )}
          </div>

          <div style={{ textAlign:"center", marginTop:20, fontSize:11, color:"#1e293b", fontFamily:"'JetBrains Mono',monospace" }}>
            🔒 Secured with Project Vault Cloud · End-to-end encrypted
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   APP SHELL (sidebar + content)
═══════════════════════════════════════════════════════════════ */
const AppShell = ({ user, profile, onLogout }) => {
  const [activePage, setActivePage] = useState("dashboard");
  const [notification, setNotification] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [forkData, setForkData] = useState(null);
  const [graphSelectId, setGraphSelectId] = useState(null);
  const { projects, loading: projLoading, refetch: refetchProjects } = useProjects();
  const { patterns, loading: patLoading } = usePatterns();
  const { members, loading: memLoading, refetch: refetchMembers } = useTeamMembers();

  const navigateTo = (page, opts = {}) => {
    if (opts.fork) setForkData(opts.fork);
    if (opts.graphSelectId) setGraphSelectId(opts.graphSelectId);
    setActivePage(page);
    setSidebarOpen(false);
  };

  const displayName = profile?.display_name || user?.email?.split("@")[0] || "User";
  const displayRole = profile?.role || "student";
  const canAccessFacultyModule = ["faculty", "admin"].includes(displayRole);
  const canAccessAdminModule = displayRole === "admin";

  const showNotif = (msg, type="success") => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const coreNav = [
    { id:"dashboard", icon:"⬡", label:"Dashboard" },
    { id:"graph",     icon:"◈", label:"Idea Graph" },
    { id:"explore",   icon:"⊹", label:"Explore Projects" },
    { id:"patterns",  icon:"↻", label:"Patterns" },
    { id:"timeline",  icon:"⋮", label:"Timeline" },
    { id:"gapmap",    icon:"▦", label:"Gap Map" },
  ];
  const workspaceNav = [
    { id:"submit",    icon:"＋", label:"Submit Project" },
    { id:"team",      icon:"◎", label:"Team" },
    ...(canAccessFacultyModule ? [{ id:"faculty", icon:"📚", label:"Faculty Module" }] : []),
    ...(canAccessAdminModule ? [{ id:"admin", icon:"🛡", label:"Admin Module" }] : []),
    { id:"settings",  icon:"⚙", label:"Settings" },
  ];

  const userObj = { name: displayName, role: displayRole, email: user?.email || "" };

  return (
    <div style={{ fontFamily:"'Outfit',sans-serif", background:"#04070d", minHeight:"100vh", color:"#e2e8f0", display:"flex" }}>
      {/* Mobile hamburger */}
      <div style={{ position:"fixed", top:0, left:0, right:0, height:56, background:"#06090fee", borderBottom:"1px solid #0f1929", zIndex:150, alignItems:"center", justifyContent:"space-between", padding:"0 16px" }} className="r-show-mobile">
        <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:20, fontWeight:900, letterSpacing:"-.03em", color:"#f8fafc" }}>
          <span style={{ color:"#22d3ee" }}>Project</span>Vault
        </div>
        <button className="r-hamburger" style={{ display:"block" }} onClick={()=>setSidebarOpen(!sidebarOpen)}>☰</button>
      </div>
      {/* Sidebar overlay */}
      <div className={`r-sidebar-overlay ${sidebarOpen?"open":""}`} onClick={()=>setSidebarOpen(false)} />
      {/* SIDEBAR */}
      <div className={`r-sidebar ${sidebarOpen?"open":""}`}>
        {/* Logo */}
        <div style={{ padding:"20px 20px 16px", borderBottom:"1px solid #0f1929" }}>
          <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:20, fontWeight:900, letterSpacing:"-.03em", color:"#f8fafc" }}>
            <span style={{ color:"#22d3ee" }}>Project</span>Vault
          </div>
          <div style={{ fontSize:9, color:"#1e293b", letterSpacing:".12em", textTransform:"uppercase", marginTop:2, fontFamily:"'JetBrains Mono',monospace" }}>project memory system</div>
        </div>

        {/* Nav */}
        <nav style={{ flex:1, padding:"12px 12px", overflowY:"auto" }}>
          <div style={{ fontSize:9, color:"#1e293b", letterSpacing:".15em", textTransform:"uppercase", marginBottom:8, padding:"0 8px", fontFamily:"'JetBrains Mono',monospace" }}>Main</div>
          {coreNav.map(n=>(
            <button key={n.id} className={`nav-item ${activePage===n.id?"active":""}`} onClick={()=>navigateTo(n.id)}>
              <span style={{ fontSize:14, width:18, textAlign:"center" }}>{n.icon}</span>
              {n.label}
            </button>
          ))}
          <div style={{ fontSize:9, color:"#1e293b", letterSpacing:".15em", textTransform:"uppercase", margin:"16px 0 8px", padding:"0 8px", fontFamily:"'JetBrains Mono',monospace" }}>Workspace</div>
          {workspaceNav.map(n=>(
            <button key={n.id} className={`nav-item ${activePage===n.id?"active":""}`} onClick={()=>navigateTo(n.id)}>
              <span style={{ fontSize:14, width:18, textAlign:"center" }}>{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>

        {/* User */}
        <div style={{ padding:"14px 16px", borderTop:"1px solid #0f1929", display:"flex", alignItems:"center", gap:10 }}>
          <Avatar name={displayName} size={32} />
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:12, fontWeight:600, color:"#e2e8f0", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{displayName}</div>
            <div style={{ fontSize:10, color:"#334155", textTransform:"capitalize", fontFamily:"'JetBrains Mono',monospace" }}>{displayRole}</div>
          </div>
          <button onClick={onLogout} title="Sign out" style={{ background:"none", border:"none", color:"#334155", cursor:"pointer", fontSize:14, transition:"color .15s" }}
            onMouseEnter={e=>e.target.style.color="#f87171"} onMouseLeave={e=>e.target.style.color="#334155"}>⏻</button>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="r-main" style={{ overflow:"auto" }}>
        {projLoading ? (
          <div style={{ display:"flex", alignItems:"center", justifyContent:"center", height:"100vh", gap:12 }}>
            <Spinner /> <span style={{ color:"#475569", fontSize:13 }}>Loading data...</span>
          </div>
        ) : (
          <>
            {activePage==="dashboard" && <Dashboard user={userObj} onNav={navigateTo} showNotif={showNotif} projects={projects} />}
            {activePage==="graph"     && <GraphPage showNotif={showNotif} projects={projects} initialSelectId={graphSelectId} onClearSelect={()=>setGraphSelectId(null)} onNav={navigateTo} />}
            {activePage==="explore"   && <ExplorePage onNav={navigateTo} projects={projects} />}
            {activePage==="patterns"  && <PatternsPage patterns={patterns} projects={projects} />}
            {activePage==="timeline"  && <TimelinePage projects={projects} />}
            {activePage==="gapmap"    && <GapMapPage projects={projects} />}
            {activePage==="submit"    && <SubmitPage user={userObj} authUser={user} showNotif={showNotif} onNav={navigateTo} refetchProjects={refetchProjects} forkData={forkData} onClearFork={()=>setForkData(null)} />}
            {activePage==="team"      && <TeamPage members={members} showNotif={showNotif} />}
            {activePage==="faculty"   && canAccessFacultyModule && <FacultyModulePage user={userObj} projects={projects} showNotif={showNotif} onNav={navigateTo} />}
            {activePage==="admin"     && canAccessAdminModule && <AdminModulePage user={userObj} showNotif={showNotif} />}
            {activePage==="settings"  && <SettingsPage user={userObj} showNotif={showNotif} profile={profile} authUser={user} />}
          </>
        )}
      </div>

      {/* NOTIFICATION */}
      {notification && (
        <div className="slide-in" style={{ position:"fixed", bottom:24, right:24, zIndex:999, background: notification.type==="success"?"#080d17":"#450a0a", border:`1px solid ${notification.type==="success"?"#22d3ee44":"#f87171"}`, borderRadius:10, padding:"12px 20px", fontSize:13, color: notification.type==="success"?"#22d3ee":"#f87171", boxShadow:"0 8px 32px #00000088", display:"flex", alignItems:"center", gap:10 }}>
          <span>{notification.type==="success"?"✓":"✕"}</span>
          {notification.msg}
        </div>
      )}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   DASHBOARD PAGE
═══════════════════════════════════════════════════════════════ */
const Dashboard = ({ user, onNav, showNotif, projects }) => {
  const PROJECTS = projects;
  const deployed = PROJECTS.filter(p=>p.outcome==="deployed").length;
  const stalled = PROJECTS.filter(p=>p.outcome==="stalled"||p.outcome==="blocked").length;

  const getTimeAgo = (dateStr) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  const ACTIVITY = (() => {
    const acts = [];
    const sorted = [...PROJECTS].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    // New project submissions
    sorted.slice(0, 8).forEach(p => {
      acts.push({ icon: "✦", text: `New project submitted: ${p.title}`, time: getTimeAgo(p.created_at), ts: new Date(p.created_at).getTime(), color: "#818cf8" });
    });

    // Projects with connections
    PROJECTS.filter(p => p.connections && p.connections.length > 0).forEach(p => {
      const connected = PROJECTS.find(x => x.id === p.connections[0]);
      if (connected) {
        acts.push({ icon: "◈", text: `${p.title} connected to ${connected.title}`, time: getTimeAgo(p.updated_at), ts: new Date(p.updated_at).getTime(), color: "#22d3ee" });
      }
    });

    // Forkable projects
    PROJECTS.filter(p => p.outcome === "stalled" || p.outcome === "blocked" || p.outcome === "concept").forEach(p => {
      acts.push({ icon: "◎", text: `${p.title} marked as available for forking`, time: getTimeAgo(p.updated_at), ts: new Date(p.updated_at).getTime(), color: "#60a5fa" });
    });

    // Deduplicate by text and return top 6
    const seen = new Set();
    return acts
      .sort((a, b) => b.ts - a.ts)
      .filter(a => { if (seen.has(a.text)) return false; seen.add(a.text); return true; })
      .slice(0, 6);
  })();

  return (
    <div className="r-page">
      {/* Header */}
      <div style={{ marginBottom:36 }}>
        <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:30, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:4 }}>
          Good morning, {user.name.split(" ")[0]} 👋
        </h1>
        <p style={{ fontSize:14, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>
          Your university has {PROJECTS.length} projects in memory · {stalled} stalled, waiting to be extended
        </p>
      </div>

      {/* Stat cards */}
      <div className="r-grid-4" style={{ marginBottom:32 }}>
        {[
          { label:"Total Projects", value:PROJECTS.length, icon:"◈", color:"#22d3ee", sub:"in memory" },
          { label:"Deployed", value:deployed, icon:"✓", color:"#34d399", sub:"live products" },
          { label:"Stalled/Blocked", value:stalled, icon:"↻", color:"#f87171", sub:"ready to extend" },
          { label:"Connections", value:PROJECTS.reduce((s,p)=>s+(p.connections?.length||0),0)/2|0, icon:"⬡", color:"#818cf8", sub:"project links" },
        ].map((s,i)=>(
          <div key={i} className="stat-card" style={{ border:`1px solid ${s.color}22` }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:12 }}>
              <div style={{ fontSize:10, color:"#475569", letterSpacing:".12em", textTransform:"uppercase", fontFamily:"'JetBrains Mono',monospace" }}>{s.label}</div>
              <span style={{ fontSize:16, color:s.color }}>{s.icon}</span>
            </div>
            <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:36, fontWeight:900, color:s.color, lineHeight:1 }}>{s.value}</div>
            <div style={{ fontSize:11, color:"#334155", marginTop:6, fontFamily:"'JetBrains Mono',monospace" }}>{s.sub}</div>
          </div>
        ))}
      </div>

      <div className="r-grid-sidebar">
        {/* Recent projects */}
        <div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
            <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", letterSpacing:"-.02em" }}>Recent Projects</h2>
            <button className="btn-ghost btn-sm" onClick={()=>onNav("explore")}>View all →</button>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
            {PROJECTS.slice(0,6).map(p=>{
              const om = OUTCOME_META[p.outcome];
              const cm = getCluster(p.cluster);
              return (
                <div key={p.id} className="card" style={{ padding:"16px 20px", display:"flex", gap:16, alignItems:"center", cursor:"pointer", transition:"all .2s" }}
                  onMouseEnter={e=>e.currentTarget.style.borderColor="#1e3a5f"} onMouseLeave={e=>e.currentTarget.style.borderColor="#0f1929"}>
                  <div style={{ width:10, height:10, borderRadius:"50%", background:cm.color, flexShrink:0 }} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:14, fontWeight:600, color:"#e2e8f0", marginBottom:2, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{p.title}</div>
                    <div style={{ fontSize:11, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>{p.team} · {p.year}</div>
                  </div>
                  <Badge color={om.color}>{om.icon} {om.label}</Badge>
                </div>
              );
            })}
          </div>
        </div>

        {/* Activity feed */}
        <div>
          <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", letterSpacing:"-.02em", marginBottom:16 }}>Activity Feed</h2>
          <div className="card" style={{ padding:0, overflow:"hidden" }}>
            {ACTIVITY.map((a,i)=>(
              <div key={i} style={{ padding:"14px 18px", borderBottom: i<ACTIVITY.length-1?"1px solid #0a0f1a":"none", display:"flex", gap:12, alignItems:"flex-start" }}>
                <span style={{ fontSize:14, color:a.color, flexShrink:0, marginTop:1 }}>{a.icon}</span>
                <div>
                  <div style={{ fontSize:12, color:"#94a3b8", lineHeight:1.5 }}>{a.text}</div>
                  <div style={{ fontSize:10, color:"#1e293b", marginTop:3, fontFamily:"'JetBrains Mono',monospace" }}>{a.time}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Quick action */}
          <div style={{ marginTop:16, background:"#080d17", border:"1px solid #22d3ee22", borderRadius:12, padding:20 }}>
            <div style={{ fontSize:13, fontWeight:600, color:"#22d3ee", marginBottom:6 }}>✦ New semester starting?</div>
            <div style={{ fontSize:12, color:"#475569", lineHeight:1.6, marginBottom:12 }}>Submit your project before the semester ends and contribute to institutional memory.</div>
            <button className="btn-primary btn-sm" onClick={()=>onNav("submit")}>Submit a Project →</button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   GRAPH PAGE
═══════════════════════════════════════════════════════════════ */
/* Force-directed layout calculation */
const computeLayout = (projects, width, height) => {
  const padding = 90;
  const nodes = projects.map(p => ({ ...p, connections: p.connections || [] }));
  if (!nodes.length) return nodes;

  const clusters = [...new Set(nodes.map(n => n.cluster))];
  const cx = width / 2, cy = height / 2;
  const clusterRadius = Math.min(width, height) * 0.34;
  const clusterCenters = {};
  clusters.forEach((c, i) => {
    const angle = (2 * Math.PI * i) / clusters.length - Math.PI / 2;
    clusterCenters[c] = {
      x: cx + Math.cos(angle) * clusterRadius,
      y: cy + Math.sin(angle) * clusterRadius,
    };
  });

  // Place nodes in concentric rings within each cluster
  const clusterGroups = {};
  nodes.forEach(n => {
    if (!clusterGroups[n.cluster]) clusterGroups[n.cluster] = [];
    clusterGroups[n.cluster].push(n);
  });

  Object.entries(clusterGroups).forEach(([cluster, group]) => {
    const cc = clusterCenters[cluster] || { x: cx, y: cy };
    const count = group.length;
    if (count === 1) {
      group[0].x = cc.x;
      group[0].y = cc.y;
    } else {
      const spacing = 75;
      const nodesPerRing = 6;
      group.forEach((n, idx) => {
        const ring = Math.floor(idx / nodesPerRing);
        const posInRing = idx % nodesPerRing;
        const ringCount = Math.min(nodesPerRing, count - ring * nodesPerRing);
        const r = spacing * (ring + 1);
        const angleOffset = ring * 0.35;
        const a = (2 * Math.PI * posInRing) / ringCount + angleOffset;
        n.x = cc.x + Math.cos(a) * r;
        n.y = cc.y + Math.sin(a) * r;
      });
    }
    group.forEach(n => { n.vx = 0; n.vy = 0; });
  });

  // Force simulation to resolve overlaps
  const minDist = 85;
  for (let iter = 0; iter < 180; iter++) {
    const alpha = Math.pow(1 - iter / 180, 2);
    const strength = alpha * 0.5;

    // Repulsion
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        let dx = nodes[j].x - nodes[i].x;
        let dy = nodes[j].y - nodes[i].y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 0.5;
        if (dist < minDist) {
          const force = ((minDist - dist) / dist) * strength * 2.5;
          nodes[i].vx -= dx * force;
          nodes[i].vy -= dy * force;
          nodes[j].vx += dx * force;
          nodes[j].vy += dy * force;
        }
      }
    }

    // Cluster attraction
    nodes.forEach(n => {
      const cc = clusterCenters[n.cluster] || { x: cx, y: cy };
      n.vx += (cc.x - n.x) * strength * 0.012;
      n.vy += (cc.y - n.y) * strength * 0.012;
    });

    // Connected node attraction
    nodes.forEach(n => {
      (n.connections || []).forEach(cid => {
        const t = nodes.find(x => x.id === cid);
        if (!t) return;
        let dx = t.x - n.x;
        let dy = t.y - n.y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 1;
        if (dist > 150) {
          const force = (dist - 150) / dist * strength * 0.006;
          n.vx += dx * force;
          n.vy += dy * force;
          t.vx -= dx * force;
          t.vy -= dy * force;
        }
      });
    });

    // Apply
    nodes.forEach(n => {
      n.vx *= 0.55;
      n.vy *= 0.55;
      n.x += n.vx;
      n.y += n.vy;
      n.x = Math.max(padding, Math.min(width - padding, n.x));
      n.y = Math.max(padding, Math.min(height - padding, n.y));
    });
  }

  return nodes;
};

const GraphPage = ({ showNotif, projects, initialSelectId, onClearSelect, onNav }) => {
  const W = 1100, H = 850;
  const PROJECTS = useRef([]);
  const [layoutNodes, setLayoutNodes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [filter, setFilter] = useState("all");
  const [showEdges, setShowEdges] = useState(true);
  const [search, setSearch] = useState("");
  const [detailProject, setDetailProject] = useState(null);

  // Compute layout when projects change
  useEffect(() => {
    const laid = computeLayout(projects, W, H);
    PROJECTS.current = laid;
    setLayoutNodes(laid);
  }, [projects]);

  // Handle initial selection
  useEffect(() => {
    if (initialSelectId) {
      const p = PROJECTS.current.find(x => x.id === initialSelectId);
      if (p) setSelected(p);
      if (onClearSelect) onClearSelect();
    }
  }, [initialSelectId]);

  const visible = layoutNodes.filter(p => {
    const ms = matchesProjectSearch(p, search);
    const mf = filter === "all" || p.cluster === filter;
    return ms && mf;
  });
  const vIds = new Set(visible.map(p => p.id));

  const focusId = selected?.id || hovered;
  const focusP = focusId ? layoutNodes.find(p => p.id === focusId) : null;
  const isHl = (p) => !focusP || p.id === focusP.id || (focusP.connections || []).includes(p.id);

  const nodeR = (p) => p.outcome === "deployed" ? 18 : p.outcome === "prototype" ? 14 : 10;

  return (
    <div style={{ height:"100vh", display:"flex", flexDirection:"column" }}>
      {/* Toolbar */}
      <div style={{ padding:"14px 24px", borderBottom:"1px solid #0f1929", display:"flex", gap:12, alignItems:"center", background:"#06090f", flexShrink:0, flexWrap:"wrap" }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, background:"#04070d", border:"1px solid #0f1929", padding:"7px 14px", borderRadius:7, flex:1, maxWidth:280, minWidth:180 }}>
          <span style={{ color:"#334155" }}>⌕</span>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search projects, domains, tags..." style={{ background:"none", border:"none", color:"#e2e8f0", fontSize:12, width:"100%", fontFamily:"'JetBrains Mono',monospace" }} />
        </div>
        <select value={filter} onChange={e=>setFilter(e.target.value)} style={{ background:"#04070d", border:"1px solid #0f1929", borderRadius:7, padding:"8px 12px", color:"#94a3b8", fontSize:12, fontFamily:"'JetBrains Mono',monospace", cursor:"pointer" }}>
          <option value="all">All clusters</option>
          {Object.entries(CLUSTER_META).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
          {[...new Set(layoutNodes.map(p=>p.cluster))].filter(c=>!CLUSTER_META[c]).map(c=><option key={c} value={c}>{getCluster(c).label}</option>)}
        </select>
        <label style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", fontSize:12, color:"#64748b", fontFamily:"'JetBrains Mono',monospace" }}>
          <div onClick={()=>setShowEdges(!showEdges)} style={{ width:36, height:20, borderRadius:10, background: showEdges?"#22d3ee":"#1e293b", border:"1px solid #334155", position:"relative", transition:"all .2s", cursor:"pointer" }}>
            <div style={{ position:"absolute", top:2, left: showEdges?16:2, width:14, height:14, borderRadius:"50%", background: showEdges?"#04070d":"#475569", transition:"all .2s" }} />
          </div>
          Connections
        </label>
        <div className="r-legend-cluster">
          {Object.entries(CLUSTER_META).map(([k,v])=>(
            <div key={k} style={{ display:"flex", alignItems:"center", gap:5, fontSize:10, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>
              <div style={{ width:8, height:8, borderRadius:"50%", background:v.color }} />{v.label}
            </div>
          ))}
        </div>
      </div>

      <div style={{ flex:1, display:"flex", overflow:"hidden" }}>
        {/* SVG Graph */}
        <div style={{ flex:1, position:"relative", background:"#04070d" }}>
          <svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} style={{ display:"block" }}>
            <defs>
              {Object.entries(CLUSTER_META).map(([k,v])=>(
                <radialGradient key={k} id={`halo-${k}`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={v.color} stopOpacity=".08" />
                  <stop offset="100%" stopColor={v.color} stopOpacity="0" />
                </radialGradient>
              ))}
              <filter id="glow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            </defs>

            {/* Subtle grid */}
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#0f1929" strokeWidth="0.3" />
            </pattern>
            <rect width={W} height={H} fill="url(#grid)" opacity="0.5" />

            {/* Cluster halos */}
            {Object.keys(CLUSTER_META).map(cluster=>{
              const nodes = visible.filter(p=>p.cluster===cluster);
              if (!nodes.length) return null;
              const hx = nodes.reduce((s,p)=>s+p.x,0)/nodes.length;
              const hy = nodes.reduce((s,p)=>s+p.y,0)/nodes.length;
              const spread = Math.max(60, ...nodes.map(n=>Math.sqrt((n.x-hx)**2+(n.y-hy)**2))) + 40;
              return (
                <g key={cluster}>
                  <circle cx={hx} cy={hy} r={spread} fill={`url(#halo-${cluster})`} />
                  <text x={hx} y={hy - spread + 14} textAnchor="middle" fontSize="10" fill={getCluster(cluster).color} opacity="0.3" fontFamily="'Outfit',sans-serif" fontWeight="700" letterSpacing="0.1em">
                    {getCluster(cluster).label.toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Edges */}
            {showEdges && layoutNodes.map(p=>(p.connections || []).map(cid=>{
              if (p.id>=cid) return null;
              const t = layoutNodes.find(x=>x.id===cid);
              if (!t||!vIds.has(p.id)||!vIds.has(cid)) return null;
              const active = !focusP||(focusP.id===p.id||focusP.id===cid);
              const edgeColor = active ? getCluster(p.cluster).color : "#0f1929";
              return (
                <line key={`${p.id}-${cid}`} x1={p.x} y1={p.y} x2={t.x} y2={t.y}
                  stroke={edgeColor} strokeWidth={active?1.2:.5} opacity={active?.4:.15}
                  strokeDasharray={active?"":" 3 3"} />
              );
            }))}

            {/* Nodes */}
            {visible.map(p=>{
              const cm = getCluster(p.cluster);
              const r = nodeR(p);
              const isSel = selected?.id===p.id;
              const isHov = hovered===p.id;
              const hl = isHl(p);
              return (
                <g key={p.id} className="node-g" opacity={hl?1:.12}
                  onClick={()=>setSelected(isSel?null:p)}
                  onMouseEnter={()=>setHovered(p.id)}
                  onMouseLeave={()=>setHovered(null)}
                  style={{ transition:"opacity .3s" }}>
                  {(isSel||isHov) && <circle cx={p.x} cy={p.y} r={r+16} fill={cm.color} opacity=".05" />}
                  {isSel && <circle cx={p.x} cy={p.y} r={r+8} fill="none" stroke={cm.color} strokeWidth={1} opacity=".3" strokeDasharray="3 3">
                    <animateTransform attributeName="transform" type="rotate" from={`0 ${p.x} ${p.y}`} to={`360 ${p.x} ${p.y}`} dur="12s" repeatCount="indefinite"/>
                  </circle>}
                  <circle cx={p.x} cy={p.y} r={r} fill={isSel?cm.color:"#080d17"} stroke={cm.color} strokeWidth={isSel?0:1.5} filter={(isSel||isHov)?"url(#glow)":"none"} />
                  <title>{p.title}</title>
                  <text x={p.x} y={p.y+r+14} textAnchor="middle" fontSize="9" fill={cm.color} opacity={hl?.8:.3} fontFamily="'JetBrains Mono',monospace" fontWeight="500">
                    {p.title.length>20?p.title.slice(0,19)+"…":p.title}
                  </text>
                  <text x={p.x} y={p.y+r+25} textAnchor="middle" fontSize="8" fill="#334155" fontFamily="'JetBrains Mono',monospace">{p.year}</text>
                </g>
              );
            })}
          </svg>

          {/* Legend */}
          <div style={{ position:"absolute", bottom:20, left:20, background:"#06090fee", border:"1px solid #0f1929", borderRadius:10, padding:"14px 18px", backdropFilter:"blur(8px)" }}>
            <div style={{ fontSize:9, color:"#475569", letterSpacing:".12em", textTransform:"uppercase", marginBottom:10, fontFamily:"'JetBrains Mono',monospace", fontWeight:600 }}>Node Size = Impact</div>
            {[["Deployed","✓",18,"#34d399"],["Prototype","◎",14,"#60a5fa"],["Concept","◇",10,"#94a3b8"]].map(([d,icon,s,color])=>(
              <div key={d} style={{ display:"flex", alignItems:"center", gap:10, marginBottom:6 }}>
                <div style={{ width:s*1.1, height:s*1.1, borderRadius:"50%", border:`1.5px solid ${color}`, background:`${color}15`, flexShrink:0 }} />
                <span style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace" }}>{icon} {d}</span>
              </div>
            ))}
          </div>

          {/* Stats overlay */}
          <div style={{ position:"absolute", top:16, right:16, display:"flex", gap:8 }}>
            <div style={{ background:"#06090fee", border:"1px solid #0f1929", borderRadius:8, padding:"8px 14px", backdropFilter:"blur(8px)" }}>
              <div style={{ fontSize:22, fontWeight:900, color:"#22d3ee", fontFamily:"'Outfit',sans-serif", lineHeight:1 }}>{visible.length}</div>
              <div style={{ fontSize:9, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>nodes</div>
            </div>
            <div style={{ background:"#06090fee", border:"1px solid #0f1929", borderRadius:8, padding:"8px 14px", backdropFilter:"blur(8px)" }}>
              <div style={{ fontSize:22, fontWeight:900, color:"#818cf8", fontFamily:"'Outfit',sans-serif", lineHeight:1 }}>
                {layoutNodes.reduce((s,p)=>{
                  (p.connections||[]).forEach(c=>{ if(p.id<c && vIds.has(p.id) && vIds.has(c)) s++; });
                  return s;
                },0)}
              </div>
              <div style={{ fontSize:9, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>edges</div>
            </div>
          </div>
        </div>

        {/* Detail panel */}
        <div style={{ width: selected?340:0, transition:"width .3s ease", borderLeft:"1px solid #0f1929", background:"#06090f", overflow:"hidden", flexShrink:0 }}>
          {selected && (
            <div className="slide-in" style={{ width:340, padding:24, overflowY:"auto", height:"100%" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 }}>
                <Badge color={getCluster(selected.cluster).color}>{getCluster(selected.cluster).label}</Badge>
                <button onClick={()=>setSelected(null)} style={{ background:"none", border:"none", color:"#475569", fontSize:20, cursor:"pointer", lineHeight:1, transition:"color .15s" }}
                  onMouseEnter={e=>e.target.style.color="#f87171"} onMouseLeave={e=>e.target.style.color="#475569"}>×</button>
              </div>

              <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:20, fontWeight:800, color:"#f8fafc", lineHeight:1.2, marginBottom:4, letterSpacing:"-.02em" }}>{selected.title}</h2>
              <div style={{ fontSize:12, color:"#475569", marginBottom:selected.faculty_guide_name?6:16, fontFamily:"'JetBrains Mono',monospace" }}>{selected.year} · {selected.team}</div>
              {selected.faculty_guide_name && <div style={{ fontSize:11, color:"#64748b", marginBottom:16, fontFamily:"'JetBrains Mono',monospace" }}>Faculty Guide · {selected.faculty_guide_name}</div>}

              <div style={{ display:"flex", flexWrap:"wrap", gap:4, marginBottom:18 }}>
                {(selected.tags||[]).map(t=>(
                  <span key={t} className="tag" style={{ background:`${getCluster(selected.cluster).color}15`, color:getCluster(selected.cluster).color, border:`1px solid ${getCluster(selected.cluster).color}33` }}>{t}</span>
                ))}
              </div>

              <Badge color={(OUTCOME_META[selected.outcome]||{color:"#94a3b8"}).color} style={{ marginBottom:18 }}>
                {(OUTCOME_META[selected.outcome]||{icon:"?",label:selected.outcome}).icon} {(OUTCOME_META[selected.outcome]||{label:selected.outcome}).label}
              </Badge>

              {[["💡 Motivation",selected.motivation],["🔧 Approach",selected.approach]].filter(([,v])=>v).map(([label,val])=>(
                <div key={label} style={{ marginBottom:16 }}>
                  <div style={{ fontSize:9, color:"#475569", letterSpacing:".12em", textTransform:"uppercase", marginBottom:5, fontFamily:"'JetBrains Mono',monospace" }}>{label}</div>
                  <div style={{ fontSize:12, color:"#94a3b8", lineHeight:1.7 }}>{val}</div>
                </div>
              ))}

              {/* Connected projects */}
              {(selected.connections||[]).length > 0 && (
                <div style={{ marginTop:20, paddingTop:16, borderTop:"1px solid #0f1929" }}>
                  <div style={{ fontSize:9, color:"#475569", letterSpacing:".12em", textTransform:"uppercase", marginBottom:10, fontFamily:"'JetBrains Mono',monospace" }}>
                    Connected Projects ({selected.connections.length})
                  </div>
                  {selected.connections.map(cid=>{
                    const c = layoutNodes.find(p=>p.id===cid);
                    if (!c) return null;
                    return (
                      <div key={cid} onClick={()=>setSelected(c)} style={{ padding:"10px 12px", background:"#04070d", borderRadius:8, marginBottom:6, border:"1px solid #0f1929", cursor:"pointer", display:"flex", gap:10, alignItems:"center", transition:"all .15s" }}
                        onMouseEnter={e=>e.currentTarget.style.borderColor=getCluster(c.cluster).color+"44"}
                        onMouseLeave={e=>e.currentTarget.style.borderColor="#0f1929"}>
                        <div style={{ width:8, height:8, borderRadius:"50%", background:getCluster(c.cluster).color, flexShrink:0 }} />
                        <div>
                          <div style={{ fontSize:12, color:"#e2e8f0", fontWeight:500 }}>{c.title}</div>
                          <div style={{ fontSize:10, color:"#334155", fontFamily:"'JetBrains Mono',monospace" }}>{c.year} · {c.team}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Action buttons */}
              <div style={{ marginTop:20, display:"flex", gap:8 }}>
                <button className="btn-primary btn-sm" onClick={()=>setDetailProject(selected)} style={{ flex:1 }}>View Details →</button>
              </div>
            </div>
          )}
        </div>
      </div>
      {detailProject && <ProjectDetailModal project={detailProject} onClose={()=>setDetailProject(null)} onNav={onNav} />}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   PROJECT DETAIL MODAL
═══════════════════════════════════════════════════════════════ */


const ProjectDetailModal = ({ project, onClose, onNav }) => {
  const [showPdfViewer, setShowPdfViewer] = useState(false);
  const [pdfLoadError, setPdfLoadError] = useState(false);
  const [showVersionForm, setShowVersionForm] = useState(false);
  const [activeVersion, setActiveVersion] = useState(null); // null = original (V1)
  const [versionFormData, setVersionFormData] = useState({ year:"2026", team:"", improvements:"", motivation:"", approach:"", challenges:"", tips:"", outcome:"prototype", tags:"", github_url:"", demo_url:"" });
  const [submitting, setSubmitting] = useState(false);
  const { user } = useAuth();
  const { versions, loading: versionsLoading, refetch: refetchVersions } = useProjectVersions(project?.id);

  if (!project) return null;
  const p = project;
  const cm = getCluster(p.cluster);

  // Build display data based on active version
  const displayData = activeVersion
    ? { ...p, ...activeVersion, title: p.title, cluster: p.cluster, connections: p.connections, id: p.id }
    : p;
  const rawDocumentUrl = displayData.document_url || p.document_url || "";
  const apiBase = (import.meta.env.VITE_API_URL || "http://localhost:3302/api").replace(/\/+$/, "");
  const backendBase = apiBase.replace(/\/api$/, "");
  const documentUrl = rawDocumentUrl
    ? (/^https?:\/\//i.test(rawDocumentUrl)
      ? rawDocumentUrl
      : `${backendBase}${rawDocumentUrl.startsWith("/") ? "" : "/"}${rawDocumentUrl}`)
    : "";
  const om = OUTCOME_META[displayData.outcome] || { color:"#94a3b8", label:displayData.outcome, icon:"?" };

  const versionCount = versions.length;
  const metrics = activeVersion
    ? [
        { label:"Year", value:displayData.year, icon:"📅" },
        { label:"Status", value:om.label, icon:om.icon },
        { label:"Cluster", value:cm.label, icon:"◈" },
        ...(p.faculty_guide_name ? [{ label:"Faculty Guide", value:p.faculty_guide_name, icon:"👨‍🏫" }] : []),
      ]
    : [
        { label:"Year", value:displayData.year, icon:"📅" },
        { label:"Connections", value:versionCount, icon:"🔗" },
        { label:"Status", value:om.label, icon:om.icon },
        { label:"Cluster", value:cm.label, icon:"◈" },
        ...(p.faculty_guide_name ? [{ label:"Faculty Guide", value:p.faculty_guide_name, icon:"👨‍🏫" }] : []),
      ];

  const handleSubmitVersion = async () => {
    if (!user) return alert("Please sign in to submit a version.");
    if (!versionFormData.team || !versionFormData.improvements) return alert("Team name and improvements are required.");
    setSubmitting(true);
    const { error } = await submitProjectVersion({
      projectId: p.id,
      ...versionFormData,
      tags: versionFormData.tags ? versionFormData.tags.split(",").map(t=>t.trim()).filter(Boolean) : [],
    }, user.id);
    setSubmitting(false);
    if (error) return alert("Error: " + error.message);
    setShowVersionForm(false);
    setVersionFormData({ year:"2026", team:"", improvements:"", motivation:"", approach:"", challenges:"", tips:"", outcome:"prototype", tags:"", github_url:"", demo_url:"" });
    refetchVersions();
  };

  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, zIndex:9999, background:"rgba(0,0,0,.75)", backdropFilter:"blur(12px)", display:"flex", justifyContent:"center", alignItems:"flex-start", overflowY:"auto", padding:"40px 16px" }}>
      <div onClick={e=>e.stopPropagation()} className="fade-in r-modal-pad" style={{ width:"100%", maxWidth:860, background:"#080d17", border:"1px solid #0f1929", borderRadius:16, overflow:"hidden", position:"relative" }}>
        {/* Top color bar */}
        <div style={{ height:4, background:`linear-gradient(90deg, ${cm.color}, ${cm.color}88, transparent)` }} />

        {/* Close button */}
        <button onClick={onClose} style={{ position:"absolute", top:16, right:16, background:"#0f1929", border:"1px solid #1e293b", borderRadius:8, width:32, height:32, display:"flex", alignItems:"center", justifyContent:"center", color:"#94a3b8", fontSize:16, cursor:"pointer", zIndex:10 }}>✕</button>

        <div className="r-modal-pad">

          {/* ── Version Tabs ── */}
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:20, flexWrap:"wrap" }}>
            <button
              onClick={()=>setActiveVersion(null)}
              style={{ padding:"6px 16px", borderRadius:6, border: !activeVersion ? `2px solid ${cm.color}` : "1px solid #1e293b", background: !activeVersion ? cm.color+"18" : "#04070d", color: !activeVersion ? cm.color : "#64748b", fontFamily:"'Outfit',sans-serif", fontSize:12, fontWeight:700, cursor:"pointer", transition:"all .2s" }}
            >
              V1 ({p.year})
            </button>
            {versions.map(v => (
              <button
                key={v.id}
                onClick={()=>setActiveVersion(v)}
                style={{ padding:"6px 16px", borderRadius:6, border: activeVersion?.id === v.id ? `2px solid ${cm.color}` : "1px solid #1e293b", background: activeVersion?.id === v.id ? cm.color+"18" : "#04070d", color: activeVersion?.id === v.id ? cm.color : "#64748b", fontFamily:"'Outfit',sans-serif", fontSize:12, fontWeight:700, cursor:"pointer", transition:"all .2s" }}
              >
                V{v.version_number} ({v.year})
              </button>
            ))}
            {versionsLoading && <Spinner />}
            <button
              onClick={()=>setShowVersionForm(true)}
              style={{ padding:"6px 14px", borderRadius:6, border:"1px dashed #22d3ee55", background:"none", color:"#22d3ee", fontFamily:"'Outfit',sans-serif", fontSize:12, fontWeight:600, cursor:"pointer", display:"flex", alignItems:"center", gap:4 }}
            >
              + New Version
            </button>
          </div>

          {/* Submit New Version Form */}
          {showVersionForm && (
            <div style={{ background:"#04070d", border:"1px solid #22d3ee33", borderRadius:10, padding:"24px 22px", marginBottom:20 }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:18 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <span style={{ fontSize:16 }}>🚀</span>
                  <span style={{ fontFamily:"'Outfit',sans-serif", fontSize:14, fontWeight:700, color:"#22d3ee" }}>Submit New Version</span>
                </div>
                <button onClick={()=>setShowVersionForm(false)} style={{ background:"#0f1929", border:"1px solid #1e293b", borderRadius:6, width:28, height:28, display:"flex", alignItems:"center", justifyContent:"center", color:"#94a3b8", fontSize:14, cursor:"pointer" }}>✕</button>
              </div>
              <div className="r-version-grid" style={{ marginBottom:12 }}>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Team Name *</label>
                  <input className="inp" value={versionFormData.team} onChange={e=>setVersionFormData({...versionFormData, team:e.target.value})} placeholder="Your team name" />
                </div>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Year *</label>
                  <select className="inp" value={versionFormData.year} onChange={e=>setVersionFormData({...versionFormData, year:e.target.value})}>
                    {[2020,2021,2022,2023,2024,2025,2026].map(y=><option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ marginBottom:12 }}>
                <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>What did you improve? *</label>
                <textarea className="inp" rows={3} value={versionFormData.improvements} onChange={e=>setVersionFormData({...versionFormData, improvements:e.target.value})} placeholder="Describe your improvements over the previous version..." style={{ resize:"vertical" }} />
              </div>
              <div className="r-version-grid" style={{ marginBottom:12 }}>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Problem Statement</label>
                  <textarea className="inp" rows={2} value={versionFormData.motivation} onChange={e=>setVersionFormData({...versionFormData, motivation:e.target.value})} placeholder="Updated problem statement (optional)" style={{ resize:"vertical" }} />
                </div>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Proposed Solution</label>
                  <textarea className="inp" rows={2} value={versionFormData.approach} onChange={e=>setVersionFormData({...versionFormData, approach:e.target.value})} placeholder="Your approach (optional)" style={{ resize:"vertical" }} />
                </div>
              </div>
              <div className="r-version-grid" style={{ marginBottom:12 }}>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Challenges Faced</label>
                  <textarea className="inp" rows={2} value={versionFormData.challenges} onChange={e=>setVersionFormData({...versionFormData, challenges:e.target.value})} placeholder="Difficulties faced (optional)" style={{ resize:"vertical" }} />
                </div>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Tips for Future Teams</label>
                  <textarea className="inp" rows={2} value={versionFormData.tips} onChange={e=>setVersionFormData({...versionFormData, tips:e.target.value})} placeholder="Tips & suggestions (optional)" style={{ resize:"vertical" }} />
                </div>
              </div>
              <div className="r-version-grid" style={{ marginBottom:12 }}>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>GitHub Repository *</label>
                  <input className="inp" value={versionFormData.github_url} onChange={e=>setVersionFormData({...versionFormData, github_url:e.target.value})} placeholder="https://github.com/..." />
                </div>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Outcome Status</label>
                  <select className="inp" value={versionFormData.outcome} onChange={e=>setVersionFormData({...versionFormData, outcome:e.target.value})}>
                    {Object.entries(OUTCOME_META).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="r-version-grid" style={{ marginBottom:16 }}>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Tags (comma-separated)</label>
                  <input className="inp" value={versionFormData.tags} onChange={e=>setVersionFormData({...versionFormData, tags:e.target.value})} placeholder="react, python, ml" />
                </div>
                <div>
                  <label style={{ fontSize:10, color:"#64748b", fontFamily:"'JetBrains Mono',monospace", display:"block", marginBottom:4 }}>Live Demo URL</label>
                  <input className="inp" value={versionFormData.demo_url} onChange={e=>setVersionFormData({...versionFormData, demo_url:e.target.value})} placeholder="https://..." />
                </div>
              </div>
              <div style={{ display:"flex", gap:10 }}>
                <button className="btn-primary" onClick={handleSubmitVersion} disabled={submitting} style={{ opacity: submitting ? .6 : 1 }}>
                  {submitting ? "Submitting..." : "Submit Version"}
                </button>
                <button className="btn-ghost" onClick={()=>setShowVersionForm(false)}>Cancel</button>
              </div>
            </div>
          )}

          {/* Improvements banner for versions */}
          {activeVersion?.improvements && (
            <div style={{ padding:"14px 18px", background:"#22d3ee08", borderLeft:"3px solid #22d3ee", borderRadius:"0 8px 8px 0", marginBottom:20 }}>
              <div style={{ fontSize:10, color:"#22d3ee", fontFamily:"'JetBrains Mono',monospace", textTransform:"uppercase", letterSpacing:".08em", marginBottom:6 }}>Improvements in V{activeVersion.version_number}</div>
              <p style={{ fontSize:12, color:"#94a3b8", lineHeight:1.7 }}>{activeVersion.improvements}</p>
            </div>
          )}

          {/* Header */}
          <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:14 }}>
            <Badge color={cm.color}>{cm.label}</Badge>
            <Badge color={om.color}>{om.icon} {om.label}</Badge>
            {(displayData.tags || p.tags)?.map(t=>(
              <span key={t} style={{ fontSize:10, padding:"3px 10px", borderRadius:4, background:"#04070d", border:"1px solid #1e293b", color:"#64748b", fontFamily:"'JetBrains Mono',monospace" }}>{t}</span>
            ))}
          </div>

          <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:26, fontWeight:800, color:"#f1f5f9", letterSpacing:"-.03em", lineHeight:1.2, marginBottom:8 }}>{p.title}</h2>
          <div style={{ fontSize:12, color:"#475569", fontFamily:"'JetBrains Mono',monospace", marginBottom:16 }}>{displayData.team} · {displayData.year}{activeVersion ? ` · Version ${activeVersion.version_number}` : " · Original"}</div>

          {/* Motivation quote */}
          {displayData.motivation && (
            <div style={{ padding:"16px 20px", background:"#22d3ee08", borderLeft:`3px solid ${cm.color}`, borderRadius:"0 8px 8px 0", marginBottom:24 }}>
              <p style={{ fontSize:13, color:"#94a3b8", lineHeight:1.7, fontStyle:"italic" }}>"{displayData.motivation}"</p>
            </div>
          )}

          {/* Key Metrics */}
          <div className="r-metrics-grid" style={{ marginBottom:28 }}>
            {metrics.map(m=>(
              <div key={m.label} style={{ background:"#04070d", border:"1px solid #0f1929", borderRadius:10, padding:"16px 14px", textAlign:"center" }}>
                <div style={{ fontSize:20, marginBottom:6 }}>{m.icon}</div>
                <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:22, fontWeight:800, color:"#f1f5f9", lineHeight:1 }}>{m.value}</div>
                <div style={{ fontSize:10, color:"#475569", fontFamily:"'JetBrains Mono',monospace", marginTop:6, textTransform:"uppercase", letterSpacing:".06em" }}>{m.label}</div>
              </div>
            ))}
          </div>

          {/* Problem & Solution */}
          <div className="r-grid-2" style={{ marginBottom:28 }}>
            <div style={{ background:"#04070d", border:"1px solid #0f1929", borderRadius:10, padding:"20px 22px", borderLeft:"3px solid #f87171" }}>
              <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
                <span style={{ fontSize:16 }}>⚡</span>
                <span style={{ fontFamily:"'Outfit',sans-serif", fontSize:14, fontWeight:700, color:"#f87171" }}>Problem Statement</span>
              </div>
              <p style={{ fontSize:12, color:"#94a3b8", lineHeight:1.8 }}>{displayData.motivation || "No problem statement provided."}</p>
            </div>
            <div style={{ background:"#04070d", border:"1px solid #0f1929", borderRadius:10, padding:"20px 22px", borderLeft:"3px solid #34d399" }}>
              <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
                <span style={{ fontSize:16 }}>💡</span>
                <span style={{ fontFamily:"'Outfit',sans-serif", fontSize:14, fontWeight:700, color:"#34d399" }}>Proposed Solution</span>
              </div>
              <p style={{ fontSize:12, color:"#94a3b8", lineHeight:1.8 }}>{displayData.approach || "No approach documented."}</p>
            </div>
          </div>

          {/* Challenges & Tips */}
          {(displayData.challenges || displayData.tips) && (
            <div className="r-grid-2" style={{ marginBottom:28 }}>
              {displayData.challenges && (
                <div style={{ background:"#04070d", border:"1px solid #0f1929", borderRadius:10, padding:"20px 22px", borderLeft:"3px solid #fbbf24" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
                    <span style={{ fontSize:16 }}>⚠</span>
                    <span style={{ fontFamily:"'Outfit',sans-serif", fontSize:14, fontWeight:700, color:"#fbbf24" }}>Challenges Faced</span>
                  </div>
                  <p style={{ fontSize:12, color:"#94a3b8", lineHeight:1.8 }}>{displayData.challenges}</p>
                </div>
              )}
              {displayData.tips && (
                <div style={{ background:"#04070d", border:"1px solid #0f1929", borderRadius:10, padding:"20px 22px", borderLeft:"3px solid #818cf8" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
                    <span style={{ fontSize:16 }}>💬</span>
                    <span style={{ fontFamily:"'Outfit',sans-serif", fontSize:14, fontWeight:700, color:"#818cf8" }}>Tips for Future Teams</span>
                  </div>
                  <p style={{ fontSize:12, color:"#94a3b8", lineHeight:1.8 }}>{displayData.tips}</p>
                </div>
              )}
            </div>
          )}
          {(displayData.tags || p.tags)?.length > 0 && (
            <div style={{ background:"#04070d", border:"1px solid #0f1929", borderRadius:10, padding:"20px 22px", marginBottom:28 }}>
              <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
                <span style={{ fontSize:16 }}>🛠</span>
                <span style={{ fontFamily:"'Outfit',sans-serif", fontSize:14, fontWeight:700, color:"#22d3ee" }}>Technology Stack</span>
              </div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                {(displayData.tags || p.tags).map(t=>(
                  <span key={t} style={{ fontSize:11, padding:"6px 14px", borderRadius:6, background:"#0f1929", border:"1px solid #1e293b", color:"#e2e8f0", fontFamily:"'JetBrains Mono',monospace", fontWeight:500 }}>{t}</span>
                ))}
              </div>
            </div>
          )}

          {/* Outcome details */}
          <div style={{ background:"#04070d", border:"1px solid #0f1929", borderRadius:10, padding:"20px 22px", marginBottom:28 }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
              <span style={{ fontSize:16 }}>📊</span>
              <span style={{ fontFamily:"'Outfit',sans-serif", fontSize:14, fontWeight:700, color:"#fbbf24" }}>Project Outcome</span>
            </div>
            <p style={{ fontSize:12, color:"#94a3b8", lineHeight:1.8 }}>
              {displayData.outcome === "deployed" ? "This project was successfully deployed and is currently in active use. The team delivered a working solution that addresses the core problem statement."
              : displayData.outcome === "prototype" ? "A working prototype was developed demonstrating the core functionality. The project shows promise and could be extended further."
              : displayData.outcome === "concept" ? "This project remains at the conceptual stage. The idea and approach have been documented but implementation has not yet begun."
              : displayData.outcome === "stalled" ? "Development on this project has stalled. The codebase exists but active work has stopped. This is a great candidate for forking."
              : displayData.outcome === "blocked" ? "This project hit institutional or technical blockers that prevented further progress. Consider checking if those blockers have been resolved."
              : "No outcome details available."}
            </p>
          </div>



          {/* Links & Actions */}
          {showPdfViewer && documentUrl && (
            <div style={{ position:"fixed", top:0, left:0, right:0, bottom:0, background:"rgba(0,0,0,0.85)", zIndex:10000, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" }} onClick={()=>setShowPdfViewer(false)}>
              <div style={{ width:"90%", maxWidth:900, height:"85vh", background:"#222", borderRadius:12, overflow:"hidden", display:"flex", flexDirection:"column" }} onClick={e=>e.stopPropagation()}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"12px 16px", borderBottom:"1px solid #444" }}>
                  <span style={{ color:"#fff", fontWeight:600 }}>📄 Project Document</span>
                  <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                    <a
                      href={documentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open in new tab"
                      style={{ color:"#fff", textDecoration:"none", fontSize:18, lineHeight:1 }}
                    >
                      ↗
                    </a>
                    <button onClick={()=>setShowPdfViewer(false)} style={{ background:"none", border:"none", color:"#fff", fontSize:22, cursor:"pointer" }}>✕</button>
                  </div>
                </div>
                <div style={{ position:"relative", flex:1 }}>
                  <iframe
                    src={documentUrl}
                    style={{ flex:1, border:"none", width:"100%", height:"100%" }}
                    title="Project Document Viewer"
                    onError={() => setPdfLoadError(true)}
                  />
                  {pdfLoadError && (
                    <div style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", background:"#1f1f1f" }}>
                      <div style={{ padding:"14px 18px", borderRadius:10, background:"#3f3f46", color:"#fff", fontSize:13 }}>
                        No preview available. Use ↗ to open the document in a new tab.
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
            <button className="btn-primary" style={{ display:"inline-flex", alignItems:"center", gap:6 }} onClick={()=>{
              if (documentUrl) {
                setPdfLoadError(false);
                setShowPdfViewer(true);
              } else {
                alert("PDF not found. No document was uploaded for this project.");
              }
            }}>📄 See Document</button>
            <button className="btn-ghost" onClick={()=>{ onNav("graph", { graphSelectId:p.id }); onClose(); }}>View in Graph</button>
            {(displayData.github_url || p.github_url) && <a href={displayData.github_url || p.github_url} target="_blank" rel="noopener noreferrer" className="btn-ghost" style={{ textDecoration:"none", display:"inline-flex", alignItems:"center", gap:6 }}>GitHub ↗</a>}
            {(displayData.demo_url || p.demo_url) && <a href={displayData.demo_url || p.demo_url} target="_blank" rel="noopener noreferrer" className="btn-ghost" style={{ textDecoration:"none", display:"inline-flex", alignItems:"center", gap:6 }}>Live Demo ↗</a>}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   EXPLORE PAGE
═══════════════════════════════════════════════════════════════ */
const ExplorePage = ({ onNav, projects }) => {
  const PROJECTS = projects;
  const [search, setSearch] = useState("");
  const [cluster, setCluster] = useState("all");
  const [outcome, setOutcome] = useState("all");
  const [sort, setSort] = useState("year");
  const [selected, setSelected] = useState(null);

  const filtered = PROJECTS.filter(p=>{
    const ms = matchesProjectSearch(p, search);
    const mc = cluster==="all"||p.cluster===cluster;
    const mo = outcome==="all"||p.outcome===outcome;
    return ms&&mc&&mo;
  }).sort((a,b)=> sort==="year"?b.year-a.year : sort==="title"?a.title.localeCompare(b.title) : b.connections.length-a.connections.length);

  return (
    <div className="r-page">
      <div style={{ marginBottom:28 }}>
        <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:4 }}>Explore Projects</h1>
        <p style={{ fontSize:13, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>{filtered.length} of {PROJECTS.length} projects shown</p>
      </div>

      {/* Filters */}
      <div style={{ display:"flex", gap:10, marginBottom:24, flexWrap:"wrap" }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, background:"#080d17", border:"1px solid #0f1929", padding:"8px 14px", borderRadius:7, flex:1, maxWidth:320 }}>
          <span style={{ color:"#334155" }}>⌕</span>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search projects, domains, tags..." style={{ background:"none", border:"none", color:"#e2e8f0", fontSize:12, width:"100%", fontFamily:"'JetBrains Mono',monospace" }} />
        </div>
        {[["cluster",Object.entries(CLUSTER_META).map(([k,v])=>[k,v.label]),cluster,setCluster],
          ["outcome",Object.entries(OUTCOME_META).map(([k,v])=>[k,v.label]),outcome,setOutcome],
          ["sort",[["year","Newest"],["title","A–Z"],["connections","Most Connected"]],sort,setSort]
        ].map(([name,opts,val,set])=>(
          <select key={name} value={val} onChange={e=>set(e.target.value)} style={{ background:"#080d17", border:"1px solid #0f1929", borderRadius:7, padding:"8px 12px", color:"#94a3b8", fontSize:12, fontFamily:"'JetBrains Mono',monospace", cursor:"pointer" }}>
            <option value="all">{name==="sort"?"Sort by Year":name==="cluster"?"All Clusters":"All Outcomes"}</option>
            {opts.map(([v,l])=><option key={v} value={v}>{l}</option>)}
          </select>
        ))}
      </div>

      {/* Grid */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))", gap:16 }}>
        {filtered.map(p=>{
          const cm = getCluster(p.cluster);
          const om = OUTCOME_META[p.outcome];
          return (
            <div key={p.id} className="card" style={{ padding:0, overflow:"hidden", cursor:"pointer", transition:"all .25s" }}
              onClick={()=>setSelected(p)}
              onMouseEnter={e=>{ e.currentTarget.style.borderColor=cm.color+"44"; e.currentTarget.style.transform="translateY(-2px)"; }}
              onMouseLeave={e=>{ e.currentTarget.style.borderColor="#0f1929"; e.currentTarget.style.transform="translateY(0)"; }}>
              {/* Color bar */}
              <div style={{ height:3, background:cm.color, opacity:.6 }} />
              <div style={{ padding:"18px 20px" }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10 }}>
                  <Badge color={cm.color}>{cm.label}</Badge>
                  <Badge color={om.color}>{om.icon} {om.label}</Badge>
                </div>
                <h3 style={{ fontFamily:"'Outfit',sans-serif", fontSize:16, fontWeight:700, color:"#f1f5f9", marginBottom:4, lineHeight:1.3, letterSpacing:"-.02em" }}>{p.title}</h3>
                <div style={{ fontSize:11, color:"#334155", marginBottom:10, fontFamily:"'JetBrains Mono',monospace" }}>{p.team} · {p.year}</div>
                <p style={{ fontSize:12, color:"#64748b", lineHeight:1.6, marginBottom:12 }}>{p.motivation}</p>
                <div style={{ display:"flex", flexWrap:"wrap" }}>
                  {p.tags.slice(0,3).map(t=>(
                    <span key={t} style={{ fontSize:10, padding:"2px 8px", borderRadius:3, background:"#04070d", border:"1px solid #0f1929", color:"#475569", margin:"2px", fontFamily:"'JetBrains Mono',monospace" }}>{t}</span>
                  ))}
                  {p.tags.length>3 && <span style={{ fontSize:10, padding:"2px 8px", borderRadius:3, background:"#04070d", border:"1px solid #0f1929", color:"#334155", margin:"2px", fontFamily:"'JetBrains Mono',monospace" }}>+{p.tags.length-3}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div style={{ textAlign:"center", padding:"80px 24px", color:"#334155" }}>
          <div style={{ fontSize:48, marginBottom:16 }}>◇</div>
          <div style={{ fontSize:16, color:"#475569" }}>No projects match your filters</div>
          <button className="btn-ghost btn-sm" style={{ marginTop:16 }} onClick={()=>{ setSearch(""); setCluster("all"); setOutcome("all"); }}>Clear filters</button>
        </div>
      )}

      {/* Project Detail Modal */}
      {selected && <ProjectDetailModal project={selected} onClose={()=>setSelected(null)} onNav={onNav} />}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   PATTERNS PAGE
═══════════════════════════════════════════════════════════════ */
const PatternsPage = ({ patterns, projects }) => {
  const PROJECTS = projects;
  const PATTERNS = patterns;
  return (
  <div className="r-page" style={{ maxWidth:1000 }}>
    <div style={{ marginBottom:36 }}>
      <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:4 }}>Patterns & Analytics</h1>
      <p style={{ fontSize:13, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>Structural patterns found across {PROJECTS.length} projects · 2020–2023</p>
    </div>

    {/* Pattern cards */}
    <div className="r-grid-2" style={{ marginBottom:40 }}>
      {PATTERNS.map((pat,i)=>(
        <div key={i} className="card" style={{ padding:28, border:`1px solid ${pat.color}22`, position:"relative", overflow:"hidden" }}>
          <div style={{ position:"absolute", top:0, right:0, width:80, height:80, background:pat.color, opacity:.04, borderRadius:"0 12px 0 80px" }} />
          <div style={{ fontSize:28, marginBottom:12 }}>{pat.icon}</div>
          <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:18, fontWeight:700, color:pat.color, marginBottom:4 }}>{pat.title}</div>
          <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:40, fontWeight:900, color:"#f8fafc", lineHeight:1, marginBottom:10 }}>{pat.count}</div>
          <div style={{ fontSize:13, color:"#64748b", lineHeight:1.7 }}>{pat.description || pat.desc}</div>
        </div>
      ))}
    </div>

    {/* Rebuild timeline */}
    <div className="card" style={{ padding:32, marginBottom:24 }}>
      <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:20, fontWeight:700, color:"#f8fafc", marginBottom:6, letterSpacing:"-.02em" }}>The Rebuild Trap: Study Room Booking</h2>
      <p style={{ fontSize:13, color:"#475569", marginBottom:24, fontFamily:"'JetBrains Mono',monospace" }}>Same concept, rebuilt from scratch every year. Combined wasted effort: ~1,200 dev hours.</p>
      <div className="r-rebuild-row">
        {[{yr:"2019",team:"SpaceBook",note:"v1 — basic form"},{yr:"2020",team:"RoomIQ",note:"v2 — added real-time"},{yr:"2021",team:"BookIt",note:"v3 — mobile app"},{yr:"2022",team:"StudySpace",note:"v4 — redesigned"},{yr:"2023",team:"RoomHub",note:"v5 — same features"}].map((s,i)=>(
          <div key={i} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center" }}>
            <div style={{ width:"100%", height:52, background:`#f87171${22+i*16}`, borderRadius:4, display:"flex", alignItems:"center", justifyContent:"center", margin:"0 2px" }}>
              <span style={{ fontSize:11, color:"#f8fafc", fontWeight:700, fontFamily:"'JetBrains Mono',monospace" }}>v{i+1}</span>
            </div>
            <div style={{ fontSize:10, color:"#64748b", marginTop:8, textAlign:"center", fontFamily:"'JetBrains Mono',monospace" }}>{s.yr}</div>
            <div style={{ fontSize:9, color:"#334155", textAlign:"center", fontFamily:"'JetBrains Mono',monospace" }}>{s.team}</div>
            <div style={{ fontSize:9, color:"#1e293b", textAlign:"center", marginTop:2, fontFamily:"'JetBrains Mono',monospace" }}>{s.note}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop:20, padding:14, background:"#f871711a", borderRadius:8, border:"1px solid #f8717133" }}>
        <span style={{ fontSize:12, color:"#f87171", fontWeight:600 }}>ProjectVault prevents this: </span>
        <span style={{ fontSize:12, color:"#64748b" }}>New teams are shown existing work before sprint 1. A "similar project" warning fires when {'>'}82% semantic similarity is detected.</span>
      </div>
    </div>

    {/* Cross-cluster opportunity */}
    <div className="card" style={{ padding:32 }}>
      <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:20, fontWeight:700, color:"#f8fafc", marginBottom:6, letterSpacing:"-.02em" }}>Cross-Cluster Opportunity Map</h2>
      <p style={{ fontSize:13, color:"#475569", marginBottom:24, fontFamily:"'JetBrains Mono',monospace" }}>These clusters built overlapping IoT infrastructure but never shared code or vendor contracts.</p>
      <div className="r-grid-3col">
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          {["Campus Food Waste Tracker","Smart Recycling Bins","Campus Energy Monitor"].map(n=>(
            <div key={n} style={{ padding:"12px 16px", background:"#04070d", borderRadius:8, border:"1px solid #34d39922" }}>
              <div style={{ fontSize:9, color:"#34d399", marginBottom:2, fontFamily:"'JetBrains Mono',monospace" }}>SUSTAINABILITY</div>
              <div style={{ fontSize:12, color:"#e2e8f0", fontWeight:500 }}>{n}</div>
            </div>
          ))}
        </div>
        <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:4 }}>
          <div style={{ width:2, height:60, background:"linear-gradient(to bottom,transparent,#22d3ee,transparent)" }} />
          <div style={{ padding:"6px 12px", background:"#22d3ee15", border:"1px solid #22d3ee33", borderRadius:20, fontSize:10, color:"#22d3ee", fontFamily:"'JetBrains Mono',monospace", textAlign:"center", whiteSpace:"nowrap" }}>Shared IoT<br/>Infrastructure</div>
          <div style={{ width:2, height:60, background:"linear-gradient(to bottom,transparent,#22d3ee,transparent)" }} />
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          {["Library Seat Finder","Study Room Booking"].map(n=>(
            <div key={n} style={{ padding:"12px 16px", background:"#04070d", borderRadius:8, border:"1px solid #fbbf2422" }}>
              <div style={{ fontSize:9, color:"#fbbf24", marginBottom:2, fontFamily:"'JetBrains Mono',monospace" }}>CAMPUS</div>
              <div style={{ fontSize:12, color:"#e2e8f0", fontWeight:500 }}>{n}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ marginTop:20, padding:14, background:"#22d3ee0a", borderRadius:8, border:"1px solid #22d3ee22" }}>
        <span style={{ fontSize:12, color:"#22d3ee", fontWeight:600 }}>✦ Missed opportunity: </span>
        <span style={{ fontSize:12, color:"#64748b" }}>A shared sensor abstraction layer could have served all 5 projects. Zero cross-cluster communication was detected during these semesters.</span>
      </div>
    </div>
  </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   TIMELINE PAGE
═══════════════════════════════════════════════════════════════ */
const TimelinePage = ({ projects }) => {
  const PROJECTS = projects;
  const [selectedYear, setSelectedYear] = useState("all");
  const [selectedCluster, setSelectedCluster] = useState("all");

  const filtered = PROJECTS.filter(p=>{
    const my = selectedYear==="all"||p.year===+selectedYear;
    const mc = selectedCluster==="all"||p.cluster===selectedCluster;
    return my&&mc;
  });

  const years = [...new Set(PROJECTS.map(p => p.year))].sort((a, b) => b - a);

  return (
    <div className="r-page">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:28, flexWrap:"wrap", gap:16 }}>
        <div>
          <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:4 }}>Project Timeline</h1>
          <p style={{ fontSize:13, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>How ideas evolved — and where they stalled</p>
        </div>
        <div style={{ display:"flex", gap:10 }}>
          <select value={selectedYear} onChange={e=>setSelectedYear(e.target.value)} style={{ background:"#080d17", border:"1px solid #0f1929", borderRadius:7, padding:"8px 12px", color:"#94a3b8", fontSize:12, fontFamily:"'JetBrains Mono',monospace", cursor:"pointer" }}>
            <option value="all">All Years</option>
            {years.map(y=><option key={y} value={y}>{y}</option>)}
          </select>
          <select value={selectedCluster} onChange={e=>setSelectedCluster(e.target.value)} style={{ background:"#080d17", border:"1px solid #0f1929", borderRadius:7, padding:"8px 12px", color:"#94a3b8", fontSize:12, fontFamily:"'JetBrains Mono',monospace", cursor:"pointer" }}>
            <option value="all">All Clusters</option>
            {Object.entries(CLUSTER_META).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
      </div>

      <div style={{ maxWidth:780 }}>
        {years.filter(y=>selectedYear==="all"||+selectedYear===y).map(year=>{
          const yp = filtered.filter(p=>p.year===year);
          if (!yp.length) return null;
          return (
            <div key={year} style={{ display:"flex", gap:32, marginBottom:40 }}>
              <div style={{ width:72, flexShrink:0, paddingTop:6 }}>
                <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:900, color:"#0f1929", lineHeight:1 }}>{year}</div>
                <div style={{ fontSize:10, color:"#1e293b", fontFamily:"'JetBrains Mono',monospace", marginTop:2 }}>{yp.length} projects</div>
              </div>
              <div style={{ flex:1, borderLeft:"1px solid #0f1929", paddingLeft:28 }}>
                {yp.map(p=>{
                  const cm = getCluster(p.cluster);
                  const om = OUTCOME_META[p.outcome];
                  const isStalled = p.outcome==="stalled"||p.outcome==="blocked"||p.outcome==="concept";
                  return (
                    <div key={p.id} style={{ marginBottom:12, padding:"18px 20px", background:"#080d17", borderRadius:10, border:`1px solid ${cm.color}18`, cursor:"pointer", transition:"all .2s", position:"relative" }}
                      onMouseEnter={e=>{ e.currentTarget.style.borderColor=cm.color+"44"; e.currentTarget.style.background="#0a1020"; }}
                      onMouseLeave={e=>{ e.currentTarget.style.borderColor=cm.color+"18"; e.currentTarget.style.background="#080d17"; }}>
                      <div style={{ position:"absolute", left:-14, top:20, width:12, height:12, borderRadius:"50%", background:cm.color, border:"2px solid #04070d", zIndex:1 }} />
                      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", flexWrap:"wrap", gap:8, marginBottom:6 }}>
                        <div>
                          <div style={{ fontSize:15, fontWeight:600, color:"#f1f5f9", letterSpacing:"-.01em" }}>{p.title}</div>
                          <div style={{ fontSize:11, color:"#334155", fontFamily:"'JetBrains Mono',monospace", marginTop:2 }}>{p.team}</div>
                        </div>
                        <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                          <Badge color={cm.color}>{cm.label}</Badge>
                          <Badge color={om.color}>{om.icon} {om.label}</Badge>
                          {isStalled && <Badge color="#f87171">⚡ Forkable</Badge>}
                        </div>
                      </div>
                      <p style={{ fontSize:12, color:"#475569", lineHeight:1.6 }}>{p.motivation}</p>
                      {isStalled && (
                        <div style={{ marginTop:10, fontSize:11, color:"#22d3ee", fontFamily:"'JetBrains Mono',monospace" }}>
                          ↗ Available to fork and extend
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const GAPMAP_DOMAINS = [
  { key: "education", icon: "🎓", label: "Education" },
  { key: "health", icon: "🏥", label: "Health" },
  { key: "food", icon: "🍽️", label: "Food" },
  { key: "sustainability", icon: "🌱", label: "Sustainability" },
  { key: "campus", icon: "🏫", label: "Campus" },
  { key: "finance", icon: "💰", label: "Finance" },
  { key: "security", icon: "🔒", label: "Security" },
  { key: "agriculture", icon: "🌾", label: "Agriculture" },
];

const GAPMAP_TECHS = [
  { key: "web", icon: "🌐", label: "Web" },
  { key: "mobile", icon: "📱", label: "Mobile" },
  { key: "ml", icon: "🤖", label: "ML / AI" },
  { key: "iot", icon: "📡", label: "IoT" },
  { key: "blockchain", icon: "⛓️", label: "Blockchain" },
  { key: "ar/vr", icon: "🥽", label: "AR / VR" },
  { key: "cloud", icon: "☁️", label: "Cloud" },
];

const techMatch = (tags, techKey) => {
  if (!tags || !tags.length) return false;
  const lower = tags.map((t) => String(t).toLowerCase());
  const map = {
    web: ["web", "react", "vue", "angular", "html", "css", "javascript", "typescript", "nextjs", "django", "flask", "node", "express", "frontend", "backend", "fullstack", "full-stack", "rest", "api"],
    mobile: ["mobile", "android", "ios", "flutter", "react native", "swift", "kotlin", "expo"],
    ml: ["ml", "ai", "machine learning", "deep learning", "nlp", "neural", "tensorflow", "pytorch", "gpt", "llm", "computer vision", "opencv", "data science", "prediction", "chatbot"],
    iot: ["iot", "internet of things", "arduino", "raspberry", "sensor", "embedded", "mqtt", "hardware"],
    blockchain: ["blockchain", "web3", "ethereum", "solidity", "smart contract", "crypto", "nft", "defi"],
    "ar/vr": ["ar", "vr", "augmented reality", "virtual reality", "mixed reality", "3d", "unity", "unreal"],
    cloud: ["cloud", "aws", "azure", "gcp", "firebase", "serverless", "docker", "kubernetes", "devops"],
  };
  const keywords = map[techKey] || [techKey];
  return lower.some((t) => keywords.some((k) => t.includes(k)));
};

const getCellColor = (count) => {
  if (count === 0) return { bg: "#7f1d1d", border: "#991b1b", text: "#fca5a5", label: "NEVER BUILT" };
  if (count <= 2) return { bg: "#713f12", border: "#854d0e", text: "#fde68a", label: "EARLY" };
  if (count <= 5) return { bg: "#064e3b", border: "#047857", text: "#6ee7b7", label: "ACTIVE" };
  return { bg: "#164e63", border: "#0e7490", text: "#67e8f9", label: "SATURATED" };
};

const GapMapPage = ({ projects }) => {
  const [hoveredCell, setHoveredCell] = useState(null);
  const [selectedCell, setSelectedCell] = useState(null);

  const matrix = useMemo(
    () =>
      GAPMAP_DOMAINS.map((d) =>
        GAPMAP_TECHS.map((t) => {
          const matched = projects.filter((p) => (p.cluster || "").toLowerCase() === d.key && techMatch(p.tags, t.key));
          return { count: matched.length, projects: matched };
        }),
      ),
    [projects],
  );

  const stats = useMemo(() => {
    const flat = matrix.flat();
    return {
      open: flat.filter((c) => c.count === 0).length,
      early: flat.filter((c) => c.count >= 1 && c.count <= 2).length,
      active: flat.filter((c) => c.count >= 3 && c.count <= 5).length,
      saturated: flat.filter((c) => c.count > 5).length,
      total: projects.length,
      totalCells: flat.length,
    };
  }, [matrix, projects]);

  const opportunities = useMemo(() => {
    const ops = [];
    GAPMAP_DOMAINS.forEach((d, di) => {
      GAPMAP_TECHS.forEach((t, ti) => {
        ops.push({ domain: d.label, tech: t.label, dIcon: d.icon, tIcon: t.icon, count: matrix[di][ti].count, di, ti });
      });
    });
    return ops.sort((a, b) => a.count - b.count).slice(0, 10);
  }, [matrix]);

  const domainCounts = useMemo(
    () => GAPMAP_DOMAINS.map((d, di) => ({ ...d, total: matrix[di].reduce((a, b) => a + b.count, 0) })),
    [matrix],
  );

  const techCounts = useMemo(
    () => GAPMAP_TECHS.map((t, ti) => ({ ...t, total: GAPMAP_DOMAINS.reduce((a, _, di) => a + matrix[di][ti].count, 0) })),
    [matrix],
  );

  const maxDomainCount = Math.max(...domainCounts.map((d) => d.total), 1);
  const maxTechCount = Math.max(...techCounts.map((t) => t.total), 1);
  const coveragePercent = stats.totalCells > 0 ? Math.round(((stats.totalCells - stats.open) / stats.totalCells) * 100) : 0;

  const selectedProjects = selectedCell ? matrix[selectedCell.di][selectedCell.ti].projects : [];

  return (
    <div className="r-page fade-up" style={{ maxWidth: 1200, margin: "0 auto" }}>
      <div style={{ marginBottom: 36, position: "relative" }}>
        <div style={{ position: "absolute", top: -40, right: 0, width: 200, height: 200, background: "radial-gradient(circle, #22d3ee08 0%, transparent 70%)", pointerEvents: "none" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg, #22d3ee22, #a78bfa22)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, border: "1px solid #22d3ee22" }}>▦</div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-.03em", color: "#f8fafc", background: "linear-gradient(135deg, #f8fafc, #22d3ee)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                Where No One Has Built Yet.
              </h1>
              <Badge color="#f472b6" style={{ fontSize: 9 }}>NEW</Badge>
            </div>
            <p style={{ color: "#475569", fontSize: 13, marginTop: 2 }}>
              Real-time domain × technology gap analysis from <span style={{ color: "#22d3ee", fontWeight: 600 }}>{projects.length}</span> projects • <span style={{ color: coveragePercent > 60 ? "#6ee7b7" : "#fca5a5", fontWeight: 600 }}>{coveragePercent}%</span> coverage
            </p>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, marginBottom: 28, flexWrap: "wrap", padding: "12px 16px", background: "#0a101e", borderRadius: 10, border: "1px solid #1e293b44" }}>
        {[
          { color: "#fca5a5", bg: "linear-gradient(135deg, #7f1d1d, #991b1b)", glow: "#ef444433", label: "Never Built (0)" },
          { color: "#fde68a", bg: "linear-gradient(135deg, #713f12, #854d0e)", glow: "#eab30833", label: "Early (1-2)" },
          { color: "#6ee7b7", bg: "linear-gradient(135deg, #064e3b, #047857)", glow: "#10b98133", label: "Active (3-5)" },
          { color: "#67e8f9", bg: "linear-gradient(135deg, #164e63, #0e7490)", glow: "#06b6d433", label: "Saturated (6+)" },
        ].map((l) => (
          <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 11, color: "#94a3b8" }}>
            <div style={{ width: 14, height: 14, borderRadius: 4, background: l.bg, boxShadow: `0 0 8px ${l.glow}`, border: `1px solid ${l.color}33` }} />
            {l.label}
          </div>
        ))}
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 10, color: "#334155", fontFamily: "'JetBrains Mono',monospace" }}>{stats.totalCells} cells</span>
      </div>

      <div className="r-grid-4" style={{ marginBottom: 28 }}>
        {[
          { v: stats.open, l: "Opportunity Cells", c: "#fca5a5", bg: "linear-gradient(135deg, #7f1d1d15, #7f1d1d08)", border: "#991b1b22", icon: "🔴", pct: stats.totalCells ? Math.round((stats.open / stats.totalCells) * 100) : 0 },
          { v: stats.early, l: "Early Territory", c: "#fde68a", bg: "linear-gradient(135deg, #713f1215, #713f1208)", border: "#854d0e22", icon: "🟡", pct: stats.totalCells ? Math.round((stats.early / stats.totalCells) * 100) : 0 },
          { v: stats.active, l: "Active Areas", c: "#6ee7b7", bg: "linear-gradient(135deg, #064e3b15, #064e3b08)", border: "#04785722", icon: "🟢", pct: stats.totalCells ? Math.round((stats.active / stats.totalCells) * 100) : 0 },
          { v: stats.saturated, l: "Saturated", c: "#67e8f9", bg: "linear-gradient(135deg, #164e6315, #164e6308)", border: "#0e749022", icon: "🔵", pct: stats.totalCells ? Math.round((stats.saturated / stats.totalCells) * 100) : 0 },
        ].map((s) => (
          <div key={s.l} className="stat-card" style={{ background: s.bg, border: `1px solid ${s.border}`, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 3, background: `${s.c}15` }}>
              <div style={{ width: `${s.pct}%`, height: "100%", background: s.c, borderRadius: 2, transition: "width .8s ease" }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <span style={{ fontSize: 22 }}>{s.icon}</span>
              <div>
                <div style={{ fontSize: 24, fontWeight: 800, color: s.c, fontFamily: "'JetBrains Mono',monospace" }}>{s.v}</div>
                <div style={{ fontSize: 10, color: "#475569", letterSpacing: ".06em", textTransform: "uppercase" }}>{s.l} · {s.pct}%</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: 0, marginBottom: 28, overflowX: "auto", border: "1px solid #1e293b55" }}>
        <div style={{ padding: "18px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#f8fafc" }}>Domain × Technology Matrix</div>
          <span style={{ fontSize: 10, color: "#334155", fontFamily: "'JetBrains Mono',monospace" }}>hover for details</span>
        </div>
        <div style={{ padding: "16px 20px 20px" }}>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 5, minWidth: 700 }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "8px 12px", fontSize: 10, color: "#475569", fontFamily: "'JetBrains Mono',monospace", letterSpacing: ".08em", textTransform: "uppercase", width: 150 }}>Domain</th>
                {GAPMAP_TECHS.map((t) => (
                  <th key={t.key} style={{ textAlign: "center", padding: "8px 6px", fontSize: 10, color: "#475569", fontFamily: "'JetBrains Mono',monospace", letterSpacing: ".04em" }}>
                    <div style={{ fontSize: 18, marginBottom: 3 }}>{t.icon}</div>
                    <div>{t.label}</div>
                  </th>
                ))}
                <th style={{ textAlign: "center", padding: "8px 6px", fontSize: 10, color: "#22d3ee", fontFamily: "'JetBrains Mono',monospace", fontWeight: 700 }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {GAPMAP_DOMAINS.map((d, di) => {
                const rowTotal = matrix[di].reduce((a, b) => a + b.count, 0);
                return (
                  <tr key={d.key}>
                    <td style={{ padding: "10px 12px", fontSize: 12, fontWeight: 600, color: "#e2e8f0", whiteSpace: "nowrap", borderRadius: 6, background: hoveredCell?.di === di ? "#1e293b22" : "transparent" }}>
                      <span style={{ marginRight: 7, fontSize: 16 }}>{d.icon}</span>
                      {d.label}
                    </td>
                    {GAPMAP_TECHS.map((t, ti) => {
                      const { count: cnt } = matrix[di][ti];
                      const cell = getCellColor(cnt);
                      const isHovered = hoveredCell?.di === di && hoveredCell?.ti === ti;
                      const isSelected = selectedCell?.di === di && selectedCell?.ti === ti;
                      return (
                        <td
                          key={t.key}
                          onMouseEnter={() => setHoveredCell({ di, ti })}
                          onMouseLeave={() => setHoveredCell(null)}
                          onClick={() => setSelectedCell(isSelected ? null : { di, ti })}
                          style={{
                            textAlign: "center",
                            padding: "12px 8px",
                            borderRadius: 8,
                            background: `linear-gradient(135deg, ${cell.bg}, ${cell.bg}dd)`,
                            border: isSelected ? `2px solid ${cell.text}` : `1px solid ${cell.border}33`,
                            transition: "all .25s ease",
                            cursor: "pointer",
                            minWidth: 85,
                            transform: isHovered ? "scale(1.08)" : "scale(1)",
                            boxShadow: isHovered ? `0 0 20px ${cell.text}22, 0 4px 12px #00000044` : isSelected ? `0 0 16px ${cell.text}33` : "none",
                            zIndex: isHovered ? 2 : 1,
                            position: "relative",
                          }}
                        >
                          <div style={{ fontSize: 20, fontWeight: 800, color: cell.text, fontFamily: "'JetBrains Mono',monospace", textShadow: cnt === 0 ? `0 0 10px ${cell.text}44` : "none" }}>{cnt}</div>
                          <div style={{ fontSize: 7, color: `${cell.text}88`, letterSpacing: ".1em", marginTop: 3, textTransform: "uppercase", fontFamily: "'JetBrains Mono',monospace" }}>{cell.label}</div>
                        </td>
                      );
                    })}
                    <td style={{ textAlign: "center", padding: "10px 8px", fontSize: 16, fontWeight: 800, color: "#22d3ee", fontFamily: "'JetBrains Mono',monospace", borderRadius: 8, background: "#22d3ee08" }}>
                      {rowTotal}
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td style={{ padding: "10px 12px", fontSize: 10, fontWeight: 700, color: "#22d3ee", textTransform: "uppercase", letterSpacing: ".08em", fontFamily: "'JetBrains Mono',monospace" }}>Total</td>
                {techCounts.map((t) => (
                  <td key={t.key} style={{ textAlign: "center", padding: "10px 8px", fontSize: 14, fontWeight: 800, color: "#22d3ee", fontFamily: "'JetBrains Mono',monospace", borderRadius: 8, background: "#22d3ee08" }}>
                    {t.total}
                  </td>
                ))}
                <td style={{ textAlign: "center", padding: "10px 8px", fontSize: 16, fontWeight: 900, color: "#f8fafc", fontFamily: "'JetBrains Mono',monospace", borderRadius: 8, background: "linear-gradient(135deg, #22d3ee15, #a78bfa15)" }}>
                  {projects.length}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {selectedCell && selectedProjects.length > 0 && (
        <div className="card fade-up" style={{ padding: 20, marginBottom: 28, border: "1px solid #22d3ee22" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 16 }}>{GAPMAP_DOMAINS[selectedCell.di].icon}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: "#f8fafc" }}>{GAPMAP_DOMAINS[selectedCell.di].label}</span>
              <span style={{ color: "#334155", fontSize: 11 }}>×</span>
              <span style={{ fontSize: 16 }}>{GAPMAP_TECHS[selectedCell.ti].icon}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: "#f8fafc" }}>{GAPMAP_TECHS[selectedCell.ti].label}</span>
            </div>
            <button onClick={() => setSelectedCell(null)} style={{ background: "none", border: "none", color: "#475569", cursor: "pointer", fontSize: 16 }}>✕</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
            {selectedProjects.map((p) => (
              <div key={p.id} style={{ padding: "12px 14px", background: "#0f172a", border: "1px solid #1e293b44", borderRadius: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0", marginBottom: 4 }}>{p.title}</div>
                <div style={{ fontSize: 10, color: "#475569" }}>{p.team} · {p.year}</div>
                {p.tags?.length > 0 && (
                  <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
                    {p.tags.slice(0, 4).map((tag) => (
                      <span key={tag} className="tag" style={{ fontSize: 9 }}>{tag}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="r-grid-2" style={{ marginBottom: 28 }}>
        <div className="card" style={{ padding: 0, border: "1px solid #1e293b55" }}>
          <div style={{ padding: "18px 20px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#f8fafc" }}>🎯 Top Opportunities</div>
            <span style={{ fontSize: 10, color: "#334155", fontFamily: "'JetBrains Mono',monospace" }}>{opportunities.filter((o) => o.count === 0).length} gaps</span>
          </div>
          <div style={{ padding: "14px 20px 20px" }}>
            {opportunities.length === 0 ? (
              <div style={{ color: "#334155", fontSize: 13, textAlign: "center", padding: 20 }}>All combinations have projects! 🎉</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {opportunities.map((op, i) => {
                  const isGap = op.count === 0;
                  const cellC = getCellColor(op.count);
                  return (
                    <div
                      key={`${op.domain}-${op.tech}-${i}`}
                      onClick={() => setSelectedCell({ di: op.di, ti: op.ti })}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "10px 14px",
                        background: isGap ? "#7f1d1d0a" : `${cellC.bg}0a`,
                        border: `1px solid ${isGap ? "#991b1b" : cellC.border}18`,
                        borderRadius: 8,
                        cursor: "pointer",
                        transition: "all .2s",
                      }}
                    >
                      <span style={{ fontSize: 11, width: 20, textAlign: "center", color: "#334155", fontFamily: "'JetBrains Mono',monospace", fontWeight: 700 }}>#{i + 1}</span>
                      <span style={{ fontSize: 14 }}>{op.dIcon}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: isGap ? "#fca5a5" : cellC.text, flex: 1 }}>{op.domain}</span>
                      <span style={{ fontSize: 9, color: "#334155" }}>×</span>
                      <span style={{ fontSize: 14 }}>{op.tIcon}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: isGap ? "#fca5a5" : cellC.text }}>{op.tech}</span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: cellC.text, fontFamily: "'JetBrains Mono',monospace", width: 20, textAlign: "right" }}>{op.count}</span>
                      {isGap && <Badge color="#f87171" style={{ fontSize: 7 }}>GAP</Badge>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="card" style={{ padding: 0, border: "1px solid #1e293b55" }}>
          <div style={{ padding: "18px 20px 0" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#f8fafc" }}>📊 Distribution</div>
          </div>
          <div style={{ padding: "14px 20px 10px" }}>
            <div style={{ fontSize: 10, color: "#475569", textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 10, fontFamily: "'JetBrains Mono',monospace" }}>By Domain</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
              {[...domainCounts].sort((a, b) => b.total - a.total).map((d) => (
                <div key={d.key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 14, width: 22, textAlign: "center" }}>{d.icon}</span>
                  <span style={{ fontSize: 11, color: "#94a3b8", width: 90, flexShrink: 0 }}>{d.label}</span>
                  <div style={{ flex: 1, height: 22, background: "#0a101e", borderRadius: 6, overflow: "hidden", position: "relative" }}>
                    <div
                      style={{
                        width: `${(d.total / maxDomainCount) * 100}%`,
                        height: "100%",
                        background: "linear-gradient(90deg, #22d3ee22, #22d3ee55, #22d3ee88)",
                        borderRadius: 6,
                        transition: "width .8s cubic-bezier(.4,0,.2,1)",
                        boxShadow: d.total > 0 ? "0 0 12px #22d3ee15" : "none",
                      }}
                    />
                    {d.total > 0 && <span style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", fontSize: 10, fontWeight: 700, color: "#f8fafc", fontFamily: "'JetBrains Mono',monospace", textShadow: "0 1px 4px #000" }}>{d.total}</span>}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 10, color: "#475569", textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 10, fontFamily: "'JetBrains Mono',monospace" }}>By Technology</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[...techCounts].sort((a, b) => b.total - a.total).map((t) => (
                <div key={t.key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 14, width: 22, textAlign: "center" }}>{t.icon}</span>
                  <span style={{ fontSize: 11, color: "#94a3b8", width: 90, flexShrink: 0 }}>{t.label}</span>
                  <div style={{ flex: 1, height: 22, background: "#0a101e", borderRadius: 6, overflow: "hidden", position: "relative" }}>
                    <div
                      style={{
                        width: `${(t.total / maxTechCount) * 100}%`,
                        height: "100%",
                        background: "linear-gradient(90deg, #a78bfa22, #a78bfa55, #a78bfa88)",
                        borderRadius: 6,
                        transition: "width .8s cubic-bezier(.4,0,.2,1)",
                        boxShadow: t.total > 0 ? "0 0 12px #a78bfa15" : "none",
                      }}
                    />
                    {t.total > 0 && <span style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", fontSize: 10, fontWeight: 700, color: "#f8fafc", fontFamily: "'JetBrains Mono',monospace", textShadow: "0 1px 4px #000" }}>{t.total}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   SUBMIT PROJECT PAGE
═══════════════════════════════════════════════════════════════ */
const SubmitPage = ({ user, authUser, showNotif, onNav, refetchProjects, forkData, onClearFork }) => {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => {
    if (forkData) {
      if (onClearFork) onClearFork();
      return { ...forkData };
    }
    return { title:"", team:"", facultyGuideName:"", year:"2024", cluster:"", tags:[], outcome:"", motivation:"", approach:"", challenges:"", tips:"", github:"", demo:"" };
  });
  const [warning, setWarning] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const TAGS_OPTIONS = ["web","mobile","IoT","AI","hardware","sustainability","health","campus","education","food","data","community","utility","scheduling","real-time","social"];

  const toggleTag = (t) => setForm(p=>({ ...p, tags: p.tags.includes(t)?p.tags.filter(x=>x!==t):[...p.tags,t] }));

  const checkSimilar = () => {
    if (form.title.toLowerCase().includes("room")||form.motivation.toLowerCase().includes("booking")) {
      setWarning({ title:"Study Room Booking (2020)", team:"RoomIQ", msg:"A highly similar project was submitted in 2020. Review it before continuing — you may be able to fork it instead." });
    } else if (form.tags.includes("IoT")&&form.tags.includes("campus")) {
      setWarning({ title:"Campus Energy Monitor (2022)", team:"WattWatch", msg:"A similar IoT + campus project exists. Consider reaching out to that team before rebuilding the sensor layer." });
    } else {
      setWarning(null);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    const { error } = await submitProject(form, authUser?.id);
    setSubmitting(false);
    if (error) {
      showNotif(error.message, "error");
      return;
    }
    setSubmitted(true);
    showNotif("Project submitted successfully! It will appear in the graph shortly.");
    if (refetchProjects) refetchProjects();
    setTimeout(()=>onNav("dashboard"), 2500);
  };

  if (submitted) return (
    <div style={{ padding:"80px 40px", textAlign:"center" }}>
      <div style={{ fontSize:64, marginBottom:20 }}>✓</div>
      <h2 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#34d399", marginBottom:8 }}>Project Submitted!</h2>
      <p style={{ fontSize:14, color:"#64748b" }}>Redirecting to dashboard...</p>
    </div>
  );

  return (
    <div className="r-page" style={{ maxWidth:740 }}>
      <div style={{ marginBottom:28 }}>
        <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:4 }}>Submit a Project</h1>
        <p style={{ fontSize:13, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>Contribute to institutional memory · Takes ~10 minutes</p>
      </div>

      {/* Step indicator */}
      <div style={{ display:"flex", gap:0, marginBottom:36, background:"#080d17", border:"1px solid #0f1929", borderRadius:10, overflow:"hidden" }}>
        {[["1","Project Info"],["2","Details"],["3","Links & Submit"]].map(([n,l],i)=>(
          <div key={n} onClick={()=>setStep(+n)} style={{ flex:1, padding:"12px 16px", background: step===+n?"#22d3ee15":"none", borderRight: i<2?"1px solid #0f1929":"none", cursor:"pointer", transition:"all .2s" }}>
            <div style={{ fontSize:11, color: step===+n?"#22d3ee":"#334155", fontWeight:700, fontFamily:"'JetBrains Mono',monospace" }}>STEP {n}</div>
            <div style={{ fontSize:12, color: step===+n?"#e2e8f0":"#475569", marginTop:1 }}>{l}</div>
          </div>
        ))}
      </div>

      {step===1 && (
        <div className="fade-in">
          <div className="card" style={{ padding:28 }}>
            {[["Project Title","title","e.g. Campus Food Waste Tracker"],["Team Name","team","e.g. Team Sage"]].map(([label,key,ph])=>(
              <div key={key} style={{ marginBottom:20 }}>
                <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>{label} *</div>
                <input className="inp" placeholder={ph} value={form[key]} onChange={e=>{setForm(p=>({...p,[key]:e.target.value}));checkSimilar();}} />
              </div>
            ))}

            <div style={{ marginBottom:20 }}>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Faculty Guide Name <span style={{ color:"#334155" }}>(optional)</span></div>
              <input className="inp" placeholder="e.g. Dr. Ananya Rao" value={form.facultyGuideName || ""} onChange={e=>setForm(p=>({...p, facultyGuideName:e.target.value}))} />
            </div>

            <div className="r-grid-2" style={{ marginBottom:20 }}>
              <div>
                <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Academic Year *</div>
                <select className="inp" value={form.year} onChange={e=>setForm(p=>({...p,year:e.target.value}))}>
                  {[2020,2021,2022,2023,2024,2025,2026].map(y=><option key={y} value={y}>{y}</option>)}
                </select>
              </div>
              <div>
                <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Domain *</div>
                <select className="inp" value={form.cluster} onChange={e=>setForm(p=>({...p,cluster:e.target.value,customCluster:e.target.value==="other"?"":""}))}>
                  <option value="">Select domain...</option>
                  {SUBMISSION_DOMAIN_OPTIONS.map((k)=><option key={k} value={k}>{getCluster(k).label}</option>)}
                  <option value="other">Other</option>
                </select>
                {form.cluster==="other" && (
                  <input className="inp" style={{ marginTop:8 }} placeholder="Enter custom domain name (e.g. AR/VR)" value={form.customCluster||""} onChange={e=>setForm(p=>({...p,customCluster:e.target.value}))} />
                )}
              </div>
            </div>

            <div style={{ marginBottom:8 }}>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:10, fontFamily:"'JetBrains Mono',monospace" }}>Tags</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                {TAGS_OPTIONS.map(t=>(
                  <span key={t} onClick={()=>{toggleTag(t);checkSimilar();}} style={{ padding:"5px 12px", borderRadius:5, border:`1px solid ${form.tags.includes(t)?"#22d3ee":"#0f1929"}`, background: form.tags.includes(t)?"#22d3ee15":"none", color: form.tags.includes(t)?"#22d3ee":"#475569", fontSize:11, cursor:"pointer", transition:"all .15s", fontFamily:"'JetBrains Mono',monospace" }}>{t}</span>
                ))}
              </div>
            </div>
          </div>

          {warning && (
            <div className="fade-in" style={{ marginTop:16, padding:18, background:"#451a0a", border:"1px solid #fb923c44", borderRadius:10 }}>
              <div style={{ fontSize:12, color:"#fb923c", fontWeight:600, marginBottom:4 }}>⚠ Similar project detected</div>
              <div style={{ fontSize:12, color:"#94a3b8", marginBottom:10 }}><strong>{warning.title}</strong> by {warning.team}: {warning.msg}</div>
              <button className="btn-primary btn-sm" style={{ background:"#fb923c", marginRight:8 }} onClick={()=>onNav("graph")}>Fork instead →</button>
              <button className="btn-ghost btn-sm" onClick={()=>setWarning(null)}>Continue anyway</button>
            </div>
          )}

          <div style={{ marginTop:20, display:"flex", justifyContent:"flex-end" }}>
            <button className="btn-primary" onClick={()=>setStep(2)} disabled={!form.title||!form.team||!form.cluster}>Next: Details →</button>
          </div>
        </div>
      )}

      {step===2 && (
        <div className="fade-in">
          <div className="card" style={{ padding:28 }}>
            {[["Motivation","motivation","What problem are you solving? Why does it matter?"],["Approach","approach","How are you solving it? What tech, methods, frameworks?"]].map(([label,key,ph])=>(
              <div key={key} style={{ marginBottom:20 }}>
                <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>{label} *</div>
                <textarea className="inp" placeholder={ph} value={form[key]} onChange={e=>setForm(p=>({...p,[key]:e.target.value}))} rows={4} style={{ resize:"vertical" }} />
              </div>
            ))}
            {[["Challenges Faced","challenges","Describe the main difficulties you faced while building this project. This helps future students understand common problems and prepare better."],["Tips / Suggestions for Future Teams","tips","Share any tips, suggestions, or improvements that can help the next students who want to extend or rebuild this project."]].map(([label,key,ph])=>(
              <div key={key} style={{ marginBottom:20 }}>
                <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>{label} <span style={{ color:"#334155" }}>(optional)</span></div>
                <textarea className="inp" placeholder={ph} value={form[key]} onChange={e=>setForm(p=>({...p,[key]:e.target.value}))} rows={3} style={{ resize:"vertical" }} />
              </div>
            ))}
            <div>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Project Outcome / Status *</div>
              <select className="inp" value={form.outcome} onChange={e=>setForm(p=>({...p,outcome:e.target.value}))}>
                <option value="">Select outcome...</option>
                {Object.entries(OUTCOME_META).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>
          <div style={{ marginTop:20, display:"flex", justifyContent:"space-between" }}>
            <button className="btn-ghost" onClick={()=>setStep(1)}>← Back</button>
            <button className="btn-primary" onClick={()=>setStep(3)} disabled={!form.motivation||!form.approach||!form.outcome}>Next: Links →</button>
          </div>
        </div>
      )}

      {step===3 && (
        <div className="fade-in">
          <div className="card" style={{ padding:28 }}>
          {[["GitHub Repository","github","https://github.com/..."],["Live Demo / Deployment","demo","https://..."]].map(([label,key,ph])=>(
              <div key={key} style={{ marginBottom:20 }}>
                <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>{label} <span style={{ color:"#334155" }}>(optional)</span></div>
                <input className="inp" placeholder={ph} value={form[key]} onChange={e=>setForm(p=>({...p,[key]:e.target.value}))} />
              </div>
            ))}

            {/* PDF Upload */}
            <div style={{ marginBottom:20 }}>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Project Document <span style={{ color:"#334155" }}>(optional, PDF)</span></div>
              <label style={{ display:"flex", alignItems:"center", gap:10, padding:"12px 16px", background:"#04070d", border:"1px solid #0f1929", borderRadius:8, cursor:"pointer" }}>
                <span style={{ fontSize:13, color: form.pdfFile ? "#34d399" : "#64748b" }}>{form.pdfFile ? `📄 ${form.pdfFile.name}` : "📄 Choose PDF file..."}</span>
                <input type="file" accept=".pdf" style={{ display:"none" }} onChange={e=>{
                  const file = e.target.files?.[0];
                  if (file) setForm(p=>({...p, pdfFile: file}));
                }} />
              </label>
            </div>

            {/* Summary */}
            <div style={{ background:"#04070d", borderRadius:8, padding:18, border:"1px solid #0f1929" }}>
              <div style={{ fontSize:10, color:"#334155", letterSpacing:".12em", textTransform:"uppercase", marginBottom:12, fontFamily:"'JetBrains Mono',monospace" }}>Review Summary</div>
              {[ ["Title",form.title],["Team",form.team],["Faculty Guide",form.facultyGuideName||"—"],["Year",form.year],["Domain",form.cluster==="other"?(form.customCluster||"—"):getCluster(form.cluster).label||"—"],["Status",OUTCOME_META[form.outcome]?.label||"—"],["Tags",form.tags.join(", ")||"—"],["Challenges",form.challenges||"—"],["Tips",form.tips||"—"]].map(([k,v])=>(
                <div key={k} style={{ display:"flex", gap:16, marginBottom:6 }}>
                  <div style={{ fontSize:11, color:"#334155", width:80, flexShrink:0, fontFamily:"'JetBrains Mono',monospace" }}>{k}</div>
                  <div style={{ fontSize:11, color:"#94a3b8" }}>{v}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop:20, display:"flex", justifyContent:"space-between" }}>
            <button className="btn-ghost" onClick={()=>setStep(2)}>← Back</button>
            <button className="btn-primary" onClick={handleSubmit} disabled={submitting} style={{ display:"flex", alignItems:"center", gap:8 }}>{submitting ? <><Spinner /> Submitting...</> : "✓ Submit Project"}</button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   FACULTY MODULE PAGE
═══════════════════════════════════════════════════════════════ */
const FacultyModulePage = ({ user, projects, showNotif, onNav }) => {
  const { reviews, loading, refetch } = useFacultyReviews();
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [reviewStatus, setReviewStatus] = useState("pending");
  const [reviewNotes, setReviewNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    const currentReview = reviews.find((review) => review.project_id === selectedProjectId);
    setReviewStatus(currentReview?.review_status || "pending");
    setReviewNotes(currentReview?.review_notes || "");
  }, [reviews, selectedProjectId]);

  const selectedProject = projects.find((project) => project.id === selectedProjectId) || null;
  const reviewStats = {
    approved: reviews.filter((review) => review.review_status === "approved").length,
    revisionRequested: reviews.filter((review) => review.review_status === "revision_requested").length,
    rejected: reviews.filter((review) => review.review_status === "rejected").length,
  };

  const handleSave = async () => {
    if (!selectedProjectId) {
      showNotif("Choose a project to review.", "error");
      return;
    }

    setSaving(true);
    let error = null;
    try {
      await saveFacultyReview({
        project_id: selectedProjectId,
        review_status: reviewStatus,
        review_notes: reviewNotes,
      });
    } catch (err) {
      error = err;
    }
    setSaving(false);

    if (error) {
      showNotif(error.message || "Could not save review.", "error");
      return;
    }

    showNotif("Faculty review saved successfully.");
    refetch();
  };

  return (
    <div className="r-page">
      <div style={{ marginBottom:28 }}>
        <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:4 }}>Faculty Module</h1>
        <p style={{ fontSize:13, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>Review projects, give guidance, and unblock teams without disturbing the current workspace flow.</p>
      </div>

      <div className="r-grid-4" style={{ marginBottom:24 }}>
        {[
          { label:"Projects In Memory", value:projects.length, color:"#22d3ee" },
          { label:"Approved", value:reviewStats.approved, color:"#34d399" },
          { label:"Need Revision", value:reviewStats.revisionRequested, color:"#fbbf24" },
          { label:"Rejected", value:reviewStats.rejected, color:"#f87171" },
        ].map((item) => (
          <div key={item.label} className="stat-card" style={{ border:`1px solid ${item.color}22` }}>
            <div style={{ fontSize:10, color:"#475569", letterSpacing:".12em", textTransform:"uppercase", fontFamily:"'JetBrains Mono',monospace", marginBottom:10 }}>{item.label}</div>
            <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:34, fontWeight:900, color:item.color, lineHeight:1 }}>{item.value}</div>
          </div>
        ))}
      </div>

      <div className="r-grid-sidebar">
        <div>
          <div className="card" style={{ padding:24, marginBottom:20 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14, gap:12, flexWrap:"wrap" }}>
              <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", letterSpacing:"-.02em" }}>Review Queue</h2>
              <button className="btn-ghost btn-sm" onClick={()=>onNav("explore")}>Open Explore →</button>
            </div>

            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Select Project</div>
              <select className="inp" value={selectedProjectId} onChange={e=>setSelectedProjectId(e.target.value)}>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.title} · {project.team}</option>
                ))}
              </select>
            </div>

            {selectedProject && (
              <div style={{ padding:16, borderRadius:10, background:"#04070d", border:"1px solid #0f1929", marginBottom:14 }}>
                <div style={{ display:"flex", justifyContent:"space-between", gap:10, marginBottom:8, flexWrap:"wrap" }}>
                  <div style={{ fontSize:15, fontWeight:700, color:"#f8fafc" }}>{selectedProject.title}</div>
                  <Badge color={getCluster(selectedProject.cluster).color}>{getCluster(selectedProject.cluster).label}</Badge>
                </div>
                <div style={{ fontSize:11, color:"#475569", fontFamily:"'JetBrains Mono',monospace", marginBottom:8 }}>{selectedProject.team} · {selectedProject.year}</div>
                <div style={{ fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>{selectedProject.motivation || "No motivation shared yet."}</div>
              </div>
            )}

            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Review Status</div>
              <select className="inp" value={reviewStatus} onChange={e=>setReviewStatus(e.target.value)}>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="revision_requested">Revision Requested</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div style={{ marginBottom:18 }}>
              <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Faculty Notes</div>
              <textarea className="inp" rows={6} value={reviewNotes} onChange={e=>setReviewNotes(e.target.value)} placeholder="Add review feedback, next steps, dependencies, or approval notes." style={{ resize:"vertical" }} />
            </div>

            <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ display:"flex", alignItems:"center", gap:8 }}>
              {saving ? <><Spinner /> Saving...</> : "Save Faculty Review"}
            </button>
          </div>
        </div>

        <div>
          <div className="card" style={{ padding:24, marginBottom:20 }}>
            <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", marginBottom:14, letterSpacing:"-.02em" }}>Faculty Actions</h2>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {[
                { label:"View graph relationships", action:()=>onNav("graph") },
                { label:"Inspect pattern trends", action:()=>onNav("patterns") },
                { label:"Review team directory", action:()=>onNav("team") },
                { label:"Submit a new project", action:()=>onNav("submit") },
              ].map((item) => (
                <button key={item.label} className="btn-ghost" style={{ justifyContent:"flex-start" }} onClick={item.action}>{item.label}</button>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding:24 }}>
            <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", marginBottom:14, letterSpacing:"-.02em" }}>Recent Reviews</h2>
            {loading ? (
              <div style={{ display:"flex", alignItems:"center", gap:8, color:"#475569", fontSize:12 }}><Spinner /> Loading reviews...</div>
            ) : reviews.length === 0 ? (
              <div style={{ fontSize:12, color:"#64748b" }}>No faculty reviews yet.</div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                {reviews.slice(0, 6).map((review) => (
                  <div key={review.id} style={{ padding:"12px 14px", borderRadius:8, background:"#04070d", border:"1px solid #0f1929" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", gap:8, flexWrap:"wrap", marginBottom:6 }}>
                      <div style={{ fontSize:13, color:"#f1f5f9", fontWeight:600 }}>{review.project_title}</div>
                      <Badge color={review.review_status === "approved" ? "#34d399" : review.review_status === "revision_requested" ? "#fbbf24" : review.review_status === "rejected" ? "#f87171" : "#64748b"}>{review.review_status.replace(/_/g, " ")}</Badge>
                    </div>
                    <div style={{ fontSize:11, color:"#475569", fontFamily:"'JetBrains Mono',monospace", marginBottom:6 }}>{review.faculty_name} · {review.project_team}</div>
                    <div style={{ fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>{review.review_notes || "No notes added."}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   ADMIN MODULE PAGE
═══════════════════════════════════════════════════════════════ */
const AdminModulePage = ({ user, showNotif }) => {
  const { users, loading: usersLoading, refetch: refetchUsers } = useAdminUsers();
  const { actions, loading: actionsLoading, refetch: refetchActions } = useAdminActions();
  const [roleDrafts, setRoleDrafts] = useState({});
  const [savingUserId, setSavingUserId] = useState(null);

  const roleCounts = {
    student: users.filter((workspaceUser) => workspaceUser.role === "student").length,
    faculty: users.filter((workspaceUser) => workspaceUser.role === "faculty").length,
    admin: users.filter((workspaceUser) => workspaceUser.role === "admin").length,
  };

  const handleSaveRole = async (workspaceUser) => {
    const nextRole = roleDrafts[workspaceUser.id] || workspaceUser.role;
    setSavingUserId(workspaceUser.id);
    let error = null;
    try {
      await updateWorkspaceUserRole(workspaceUser.id, nextRole);
    } catch (err) {
      error = err;
    }
    setSavingUserId(null);

    if (error) {
      showNotif(error.message || "Could not update role.", "error");
      return;
    }

    showNotif(`Updated role for ${workspaceUser.display_name}.`);
    refetchUsers();
    refetchActions();
  };

  return (
    <div className="r-page">
      <div style={{ marginBottom:28 }}>
        <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:4 }}>Admin Module</h1>
        <p style={{ fontSize:13, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>Manage workspace roles and review privileged actions from one place.</p>
      </div>

      <div className="r-grid-4" style={{ marginBottom:24 }}>
        {[
          { label:"Total Users", value:users.length, color:"#22d3ee" },
          { label:"Students", value:roleCounts.student, color:"#60a5fa" },
          { label:"Faculty", value:roleCounts.faculty, color:"#34d399" },
          { label:"Admins", value:roleCounts.admin, color:"#f87171" },
        ].map((item) => (
          <div key={item.label} className="stat-card" style={{ border:`1px solid ${item.color}22` }}>
            <div style={{ fontSize:10, color:"#475569", letterSpacing:".12em", textTransform:"uppercase", fontFamily:"'JetBrains Mono',monospace", marginBottom:10 }}>{item.label}</div>
            <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:34, fontWeight:900, color:item.color, lineHeight:1 }}>{item.value}</div>
          </div>
        ))}
      </div>

      <div className="r-grid-sidebar">
        <div className="card" style={{ padding:24 }}>
          <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", marginBottom:14, letterSpacing:"-.02em" }}>Role Management</h2>
          {usersLoading ? (
            <div style={{ display:"flex", alignItems:"center", gap:8, color:"#475569", fontSize:12 }}><Spinner /> Loading users...</div>
          ) : (
            <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
              {users.map((workspaceUser) => {
                const draftRole = roleDrafts[workspaceUser.id] || workspaceUser.role;
                const isSelf = workspaceUser.email === user.email;
                return (
                  <div key={workspaceUser.id} style={{ padding:"14px 16px", borderRadius:10, background:"#04070d", border:"1px solid #0f1929" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", gap:12, alignItems:"flex-start", flexWrap:"wrap", marginBottom:8 }}>
                      <div>
                        <div style={{ fontSize:14, color:"#f1f5f9", fontWeight:600 }}>{workspaceUser.display_name}</div>
                        <div style={{ fontSize:11, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>{workspaceUser.email}</div>
                      </div>
                      <Badge color={workspaceUser.role === "admin" ? "#f87171" : workspaceUser.role === "faculty" ? "#34d399" : "#60a5fa"}>{workspaceUser.role}</Badge>
                    </div>

                    <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
                      <select className="inp" style={{ maxWidth:180 }} value={draftRole} onChange={e=>setRoleDrafts((prev)=>({ ...prev, [workspaceUser.id]: e.target.value }))} disabled={isSelf}>
                        <option value="student">student</option>
                        <option value="faculty">faculty</option>
                        <option value="admin">admin</option>
                      </select>
                      <button className="btn-primary btn-sm" onClick={()=>handleSaveRole(workspaceUser)} disabled={isSelf || savingUserId === workspaceUser.id || draftRole === workspaceUser.role}>
                        {savingUserId === workspaceUser.id ? "Saving..." : isSelf ? "Current Admin" : "Save Role"}
                      </button>
                      <span style={{ fontSize:11, color:"#334155", fontFamily:"'JetBrains Mono',monospace" }}>{workspaceUser.project_count || 0} projects</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card" style={{ padding:24 }}>
          <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", marginBottom:14, letterSpacing:"-.02em" }}>Admin Activity Log</h2>
          {actionsLoading ? (
            <div style={{ display:"flex", alignItems:"center", gap:8, color:"#475569", fontSize:12 }}><Spinner /> Loading actions...</div>
          ) : actions.length === 0 ? (
            <div style={{ fontSize:12, color:"#64748b" }}>No admin actions logged yet.</div>
          ) : (
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {actions.slice(0, 8).map((action) => (
                <div key={action.id} style={{ padding:"12px 14px", borderRadius:8, background:"#04070d", border:"1px solid #0f1929" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", gap:8, flexWrap:"wrap", marginBottom:6 }}>
                    <div style={{ fontSize:13, color:"#f1f5f9", fontWeight:600 }}>{action.action_type.replace(/_/g, " ")}</div>
                    <div style={{ fontSize:10, color:"#334155", fontFamily:"'JetBrains Mono',monospace" }}>{new Date(action.created_at).toLocaleString()}</div>
                  </div>
                  <div style={{ fontSize:11, color:"#475569", fontFamily:"'JetBrains Mono',monospace", marginBottom:6 }}>{action.admin_name} · {action.admin_email}</div>
                  <div style={{ fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>
                    {action.target_user_name ? `Target user: ${action.target_user_name}. ` : ""}
                    {action.target_project_title ? `Target project: ${action.target_project_title}. ` : ""}
                    {action.details?.next_role ? `Next role: ${action.details.next_role}.` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   TEAM PAGE
═══════════════════════════════════════════════════════════════ */
const TeamPage = ({ members, showNotif }) => {
  const TEAM_MEMBERS = members || [];
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Student");
  const [inviteSending, setInviteSending] = useState(false);
  const [inviteSetup, setInviteSetup] = useState(null);

  useEffect(() => {
    let mounted = true;
    getInviteRequirements()
      .then((data) => {
        if (!mounted) return;
        setInviteSetup(data);
      })
      .catch(() => {
        if (!mounted) return;
        setInviteSetup(null);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleInvite = async () => {
    if (!inviteEmail || !inviteEmail.includes("@")) {
      showNotif("Please enter a valid email address.", "error");
      return;
    }

    setInviteSending(true);
    let error = null;
    try {
      await inviteTeamMember(inviteEmail, inviteRole);
    } catch (err) {
      error = err;
    }
    setInviteSending(false);

    if (error) {
      showNotif(error.message || "Could not send invite.", "error");
      getInviteRequirements().then((data) => setInviteSetup(data)).catch(() => {});
      return;
    }

    showNotif(`Invitation sent to ${inviteEmail}!`);
    setInviteEmail("");
  };

  return (
  <div className="r-page" style={{ maxWidth:900 }}>
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:28 }}>
      <div>
        <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:4 }}>Team</h1>
        <p style={{ fontSize:13, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>Members in your university workspace</p>
      </div>
      <button className="btn-primary btn-sm" onClick={()=>document.getElementById("invite-section")?.scrollIntoView({behavior:"smooth"})}>+ Invite Member</button>
    </div>

    <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))", gap:16, marginBottom:32 }}>
      {TEAM_MEMBERS.map(m=>(
        <div key={m.id} className="card" style={{ padding:24, transition:"all .2s" }}
          onMouseEnter={e=>e.currentTarget.style.borderColor="#1e3a5f"} onMouseLeave={e=>e.currentTarget.style.borderColor="#0f1929"}>
          <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:14 }}>
            <Avatar name={m.name} size={44} />
            <div>
              <div style={{ fontSize:14, fontWeight:600, color:"#f1f5f9" }}>{m.name}</div>
              <div style={{ fontSize:11, color:"#334155", textTransform:"capitalize", fontFamily:"'JetBrains Mono',monospace" }}>{m.role}</div>
            </div>
          </div>
          <div style={{ fontSize:11, color:"#475569", marginBottom:10, fontFamily:"'JetBrains Mono',monospace" }}>{m.email}</div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <Badge color={m.cluster==="all"?"#64748b":getCluster(m.cluster).color}>{m.cluster==="all"?"All clusters":getCluster(m.cluster).label}</Badge>
            <span style={{ fontSize:11, color:"#334155", fontFamily:"'JetBrains Mono',monospace" }}>{m.project_count || m.projects || 0} projects</span>
          </div>
        </div>
      ))}
    </div>

    <div id="invite-section" className="card" style={{ padding:24 }}>
      <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", marginBottom:16, letterSpacing:"-.02em" }}>Invite New Member</h2>

      {inviteSetup && !inviteSetup.configured && (
        <div style={{ marginBottom:14, background:"#450a0a", border:"1px solid #b91c1c", borderRadius:8, padding:"12px 14px" }}>
          <div style={{ fontSize:12, fontWeight:700, color:"#fca5a5", marginBottom:8 }}>Invite Email Setup Required</div>
          <div style={{ fontSize:11, color:"#fecaca", marginBottom:8 }}>
            Missing: {(inviteSetup.missing || []).join(", ") || "None"}
          </div>
          <div style={{ fontSize:10, color:"#fca5a5", letterSpacing:".08em", textTransform:"uppercase", marginBottom:6, fontFamily:"'JetBrains Mono',monospace" }}>Required Steps</div>
          <ol style={{ margin:0, paddingLeft:16, color:"#fecaca", fontSize:11, lineHeight:1.6 }}>
            {(inviteSetup.steps || []).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="r-invite-row">
        <input className="inp" placeholder="colleague@university.edu" style={{ flex:1 }} value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} />
        <select className="inp" style={{ width:130 }} value={inviteRole} onChange={e=>setInviteRole(e.target.value)}>
          <option>Student</option><option>Faculty</option><option>Admin</option>
        </select>
        <button className="btn-primary" onClick={handleInvite} disabled={inviteSending}>
          {inviteSending ? "Sending..." : "Send Invite"}
        </button>
      </div>
    </div>
  </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   SETTINGS PAGE
═══════════════════════════════════════════════════════════════ */
const SettingsPage = ({ user, showNotif, profile, authUser }) => {
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);
  const [notifs, setNotifs] = useState({ similar:true, patterns:true, newproject:false, weekly:true });

  const handleSave = async () => {
    if (!profile?.id) { showNotif("Profile not found", "error"); return; }
    setSaving(true);
    let error = null;
    try {
      await updateProfileDisplayName(profile.id, name);
    } catch (e) {
      error = e;
    }
    setSaving(false);
    if (error) { showNotif(error.message, "error"); return; }
    showNotif("Profile updated successfully.");
  };

  return (
    <div className="r-page" style={{ maxWidth:700 }}>
      <h1 style={{ fontFamily:"'Outfit',sans-serif", fontSize:28, fontWeight:800, color:"#f8fafc", letterSpacing:"-.03em", marginBottom:32 }}>Settings</h1>

      {/* Profile */}
      <div className="card" style={{ padding:28, marginBottom:20 }}>
        <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", marginBottom:20, letterSpacing:"-.02em" }}>Profile</h2>
        <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:24 }}>
          <Avatar name={user.name} size={56} />
          <div>
            <div style={{ fontSize:14, fontWeight:600, color:"#e2e8f0" }}>{user.name}</div>
            <div style={{ fontSize:12, color:"#334155", fontFamily:"'JetBrains Mono',monospace" }}>{user.email} · {user.role}</div>
          </div>
        </div>
        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:10, color:"#64748b", letterSpacing:".12em", textTransform:"uppercase", marginBottom:7, fontFamily:"'JetBrains Mono',monospace" }}>Display Name</div>
          <input className="inp" value={name} onChange={e=>setName(e.target.value)} />
        </div>
        <button className="btn-primary btn-sm" onClick={handleSave} disabled={saving} style={{ display:"flex", alignItems:"center", gap:8 }}>{saving ? <><Spinner /> Saving...</> : "Save Changes"}</button>
      </div>

      {/* Notifications */}
      <div className="card" style={{ padding:28, marginBottom:20 }}>
        <h2 style={{ fontSize:16, fontWeight:700, color:"#f8fafc", marginBottom:20, letterSpacing:"-.02em" }}>Notifications</h2>
        {[["similar","Similar project detected when submitting","#f87171"],["patterns","New pattern found in your cluster","#fbbf24"],["newproject","New project submitted to workspace","#60a5fa"],["weekly","Weekly digest email","#34d399"]].map(([key,label,color])=>(
          <div key={key} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"12px 0", borderBottom:"1px solid #0a0f1a" }}>
            <div>
              <div style={{ fontSize:13, color:"#e2e8f0" }}>{label}</div>
            </div>
            <div onClick={()=>setNotifs(p=>({...p,[key]:!p[key]}))} style={{ width:42, height:24, borderRadius:12, background: notifs[key]?color:"#1e293b", border:"1px solid #334155", position:"relative", transition:"all .2s", cursor:"pointer", flexShrink:0 }}>
              <div style={{ position:"absolute", top:3, left: notifs[key]?20:3, width:16, height:16, borderRadius:"50%", background: notifs[key]?"#04070d":"#475569", transition:"all .2s" }} />
            </div>
          </div>
        ))}
      </div>

      {/* Danger zone */}
      <div className="card" style={{ padding:28, border:"1px solid #f8717122" }}>
        <h2 style={{ fontSize:16, fontWeight:700, color:"#f87171", marginBottom:16, letterSpacing:"-.02em" }}>Danger Zone</h2>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div>
            <div style={{ fontSize:13, color:"#e2e8f0" }}>Delete account</div>
            <div style={{ fontSize:11, color:"#475569", fontFamily:"'JetBrains Mono',monospace" }}>Permanently remove your account and data</div>
          </div>
          <button className="btn-ghost btn-sm" style={{ borderColor:"#f8717144", color:"#f87171" }}>Delete Account</button>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   ROOT APP
═══════════════════════════════════════════════════════════════ */
export default function App() {
  const [page, setPage] = useState("landing");
  const auth = useAuth();

  // Auto-redirect when user is authenticated
  useEffect(() => {
    if (auth.user && page !== "app") {
      setPage("app");
    }
  }, [auth.user]);

  const handleLogout = async () => {
    await auth.signOut();
    setPage("landing");
  };

  if (auth.loading) {
    return (
      <div style={{ fontFamily:"'Outfit',sans-serif", background:"#04070d", minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center" }}>
        <G />
        <div style={{ display:"flex", alignItems:"center", gap:12 }}>
          <Spinner />
          <span style={{ color:"#475569", fontSize:14 }}>Loading ProjectVault...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <G />
      {page==="landing" && <Landing onLogin={()=>setPage("login")} />}
      {page==="login"   && <Login authHook={auth} onSuccess={()=>setPage("app")} onBack={()=>setPage("landing")} />}
      {page==="app"     && auth.user && <AppShell user={auth.user} profile={auth.profile} onLogout={handleLogout} />}
    </>
  );
}
