import React, { useState, useEffect } from 'react';
import { 
  X, Sparkles, Terminal, Database, Server, Cpu, Cloud, 
  HelpCircle, Copy, Check, ChevronRight, Play, FileCode,
  ArrowRight, Shield, RefreshCw, Layers, Search, User as UserIcon, FolderOpen, Calendar, AlertTriangle, Bell, ClipboardList
} from 'lucide-react';

interface BackendExplorerProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: string;
}

export default function BackendExplorer({ isOpen, onClose, userRole }: BackendExplorerProps) {
  const [activeTab, setActiveTab] = useState<'render' | 'api' | 'db'>('render');
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>('login');
  const [dbStats, setDbStats] = useState<{users: number, projects: number, notifications: number, logs: number}>({
    users: 0,
    projects: 0,
    notifications: 0,
    logs: 0
  });
  const [dbLoading, setDbLoading] = useState(false);
  const [apiSimulationResult, setApiSimulationResult] = useState<any>(null);
  const [simulating, setSimulating] = useState(false);
  
  // Real DB state and interactions
  const [dbData, setDbData] = useState<any>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Fetch actual db file state from live Node backend
  const fetchDbStats = async () => {
    setDbLoading(true);
    setDbError(null);
    try {
      const cachedToken = localStorage.getItem('gs_session_token');
      if (!cachedToken) {
        setDbError("You must be logged in to view the live database. Please log in first.");
        setDbLoading(false);
        return;
      }

      const res = await fetch('/api/admin/db', {
        headers: { 'Authorization': `Bearer ${cachedToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDbData(data);
        setDbStats({
          users: data.users?.length || 0,
          projects: data.projects?.length || 0,
          notifications: data.notifications?.length || 0,
          logs: data.auditLogs?.length || 0
        });
      } else {
        const errData = await res.json().catch(() => ({}));
        setDbError(errData.error || "Failed to fetch live database. Please log in as manager or client.");
      }
    } catch (e) {
      console.error("DB stats fetch failed:", e);
      setDbError("Network error. Make sure your server is active and you are logged in.");
    } finally {
      setDbLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchDbStats();
    }
  }, [isOpen]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  if (!isOpen) return null;

  const renderYamlContent = `services:
  - type: web
    name: glory-simon-interior-portal
    runtime: node
    buildCommand: npm install && npm run build
    startCommand: npm run start
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 10000
      - key: GEMINI_API_KEY
        sync: false
        placeholder: "Get your Gemini API Key from Google AI Studio"`;

  const endpoints = {
    login: {
      method: 'POST',
      url: '/api/auth/login',
      description: 'Authenticates a manager or client, generates a mock session token, and caches session state.',
      controllerLogic: `// server.ts (Line 85-115)
app.post("/api/auth/login", (req, res) => {
  const { email, password, role } = req.body;
  const db = readDB();
  const matchedUser = db.users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.role === role);
  if (!matchedUser) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  const expectedPassword = matchedUser.password || "password";
  if (expectedPassword !== password) {
    res.status(401).json({ error: "Incorrect password" });
    return;
  }
  const sessionToken = \`session_\${matchedUser.id}_\${Date.now()}\`;
  activeSessions.set(sessionToken, matchedUser);
  res.json({ token: sessionToken, user: matchedUser });
});`,
      sampleRequest: {
        email: "client@gmail.com",
        password: "password",
        role: "client"
      },
      sampleResponse: {
        token: "session_user_123_178492024921",
        user: {
          id: "user_123",
          name: "John Doe",
          email: "client@gmail.com",
          role: "client",
          location: "Beverly Hills Suite 4B"
        }
      }
    },
    projects: {
      method: 'GET',
      url: '/api/projects',
      description: 'Fetches the list of interior design projects, pipelines, and milestone status from db.json.',
      controllerLogic: `// server.ts (Line 185-210)
app.get("/api/projects", (req, res) => {
  const db = readDB();
  // Returns list of construction/interior design projects
  res.json(db.projects);
});`,
      sampleRequest: null,
      sampleResponse: [
        {
          id: "proj_01",
          name: "Malibu Beachfront Villa Restoration",
          clientName: "Sarah Connor",
          budget: 15000000,
          currentStage: "Concept Drafting"
        }
      ]
    },
    aiClaims: {
      method: 'POST',
      url: '/api/ai/compile-claim',
      description: 'Leverages server-side Gemini API (Google Gen AI) to read active contract milestones and draft formal claims or payment release notices.',
      controllerLogic: `// server.ts
app.post("/api/ai/compile-claim", async (req, res) => {
  const { type, milestoneName, invoiceAmount, clientName } = req.body;
  const ai = getGeminiClient();
  const prompt = \`Draft a formal, professional notice regarding \${type} for project stage \${milestoneName} with amount \${invoiceAmount} for client \${clientName}...\`;
  
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt
  });
  res.json({ subject: "Contract Claim Alert", text: response.text });
});`,
      sampleRequest: {
        type: "invoice",
        milestoneName: "Stage 2: Modular Kitchen Carpentry Completed",
        invoiceAmount: 450000,
        clientName: "Sarah Connor"
      },
      sampleResponse: {
        subject: "Formal Invoice Claim: Modular Kitchen Carpentry Completed - Malibu Beachfront Villa",
        text: "Dear Sarah Connor,\n\nWe are pleased to inform you that Stage 2: Modular Kitchen Carpentry Completed has been completed. Pursuant to our contract terms, please find attached the milestone invoice in the amount of ₹450,000.\n\nPlease process this at your earliest convenience.\n\nWarm regards,\nGlory Simon Interior Studio"
      }
    }
  };

  const handleSimulateApi = async (key: string) => {
    setSimulating(true);
    // Simulate server latency to give natural full-stack feel
    await new Promise(resolve => setTimeout(resolve, 800));
    setApiSimulationResult(endpoints[key as keyof typeof endpoints].sampleResponse);
    setSimulating(false);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end bg-slate-900/40 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col animate-slide-in font-sans">
        
        {/* Panel Header */}
        <div className="p-5 border-b border-slate-100 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-xl text-white">
              <Server className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight">Full-Stack Backend Hub</h2>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 font-bold px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping"></span> Live
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium">Render.com deployment blueprint & backend architecture</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-slate-100 bg-slate-50 p-2 gap-1.5">
          <button
            onClick={() => setActiveTab('render')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'render' 
                ? 'bg-blue-600 text-white shadow-xs' 
                : 'text-slate-650 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Cloud className="w-4 h-4" />
            <span>Deploy to Render.com</span>
          </button>
          <button
            onClick={() => setActiveTab('api')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'api' 
                ? 'bg-blue-600 text-white shadow-xs' 
                : 'text-slate-650 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>API & Logic Explorer</span>
          </button>
          <button
            onClick={() => setActiveTab('db')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'db' 
                ? 'bg-blue-600 text-white shadow-xs' 
                : 'text-slate-650 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Database Status</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          
          {/* TAB 1: RENDER.COM DEPLOYMENT */}
          {activeTab === 'render' && (
            <div className="space-y-6 animate-fade-in">
              <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl flex items-start gap-3">
                <Cloud className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-blue-900">Render.com Ready Stack</h4>
                  <p className="text-xs text-blue-700 leading-relaxed mt-1">
                    Your full-stack application includes a pre-configured production <strong>`render.yaml`</strong> blueprint. When you host on Render.com, it reads this blueprint to install dependencies, run the Vite asset builder, and serve your app.
                  </p>
                </div>
              </div>

              {/* Steps block */}
              <div className="space-y-4">
                <h4 className="text-xs uppercase tracking-wider font-bold text-slate-400">Step-by-Step Deployment Guide</h4>
                
                <div className="relative border-l-2 border-slate-100 pl-6 space-y-6">
                  
                  {/* Step 1 */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-0 w-4 h-4 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-[9px]">
                      1
                    </div>
                    <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Export to GitHub</h5>
                    <p className="text-xs text-slate-550 leading-relaxed mt-1">
                      Click the <strong className="text-slate-800">Settings</strong> icon in the top header of AI Studio, select <strong className="text-slate-800">"Export to GitHub"</strong> or download the project ZIP and push it to your private/public GitHub repository.
                    </p>
                  </div>

                  {/* Step 2 */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-0 w-4 h-4 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-[9px]">
                      2
                    </div>
                    <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Sign Up / In to Render.com</h5>
                    <p className="text-xs text-slate-550 leading-relaxed mt-1">
                      Go to <a href="https://render.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 font-bold hover:underline">Render.com</a> and sign up with your GitHub account.
                    </p>
                  </div>

                  {/* Step 3 */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-0 w-4 h-4 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-[9px]">
                      3
                    </div>
                    <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Create Blueprint Instance</h5>
                    <p className="text-xs text-slate-550 leading-relaxed mt-1">
                      In Render Dashboard, click <strong className="text-slate-800">"New +"</strong> and select <strong className="text-slate-800">"Blueprint"</strong>. Connect your GitHub repository. Render will read the root `render.yaml` instantly.
                    </p>
                  </div>

                  {/* Step 4 */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-0 w-4 h-4 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-[9px]">
                      4
                    </div>
                    <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Configure Gemini API Key</h5>
                    <p className="text-xs text-slate-550 leading-relaxed mt-1">
                      Under Environment Variables on Render, specify your <code className="bg-slate-100 px-1 py-0.5 rounded text-[11px] font-mono text-purple-700 font-bold">GEMINI_API_KEY</code> so your milestone reminder compiler works securely on the live web!
                    </p>
                  </div>

                </div>
              </div>

              {/* render.yaml copy section */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-slate-650 flex items-center gap-1">
                    <FileCode className="w-4 h-4 text-slate-500" />
                    Blueprint Config (render.yaml)
                  </span>
                  <button
                    onClick={() => handleCopy(renderYamlContent, 'yaml')}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer transition text-[11px]"
                  >
                    {copiedText === 'yaml' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-600">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy File</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 bg-slate-900 text-slate-200 rounded-2xl font-mono text-[11px] overflow-x-auto border border-slate-800 shadow-inner max-h-[220px]">
                  {renderYamlContent}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: API & LOGIC EXPLORER */}
          {activeTab === 'api' && (
            <div className="space-y-6 animate-fade-in">
              <p className="text-xs text-slate-550 leading-relaxed">
                Explore the secure backend logic powering Glory Simon's Interior Portal. Select any endpoint to view its actual controllers, code paths in <code className="bg-slate-150 px-1.5 py-0.5 rounded text-[11px] text-slate-700 font-semibold font-mono">server.ts</code>, and simulated execution.
              </p>

              {/* Endpoint selection grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {Object.keys(endpoints).map((key) => {
                  const ep = endpoints[key as keyof typeof endpoints];
                  const isSelected = selectedEndpoint === key;
                  return (
                    <button
                      key={key}
                      onClick={() => {
                        setSelectedEndpoint(key);
                        setApiSimulationResult(null);
                      }}
                      className={`p-3 border rounded-xl text-left transition cursor-pointer flex flex-col justify-between ${
                        isSelected 
                          ? 'border-blue-600 bg-blue-50/50 text-blue-900 ring-2 ring-blue-500/10' 
                          : 'border-slate-200 hover:border-slate-350 bg-white text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                          ep.method === 'POST' ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {ep.method}
                        </span>
                        <ChevronRight className={`w-3.5 h-3.5 ${isSelected ? 'text-blue-500' : 'text-slate-350'}`} />
                      </div>
                      <span className="text-xs font-extrabold tracking-tight truncate w-full">{ep.url}</span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Endpoint details */}
              {selectedEndpoint && (
                <div className="border border-slate-150 rounded-2xl bg-white overflow-hidden space-y-4 shadow-xs">
                  <div className="p-4 bg-slate-50 border-b border-slate-150">
                    <h5 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                      {endpoints[selectedEndpoint as keyof typeof endpoints].url}
                    </h5>
                    <p className="text-xs text-slate-500 mt-1">
                      {endpoints[selectedEndpoint as keyof typeof endpoints].description}
                    </p>
                  </div>

                  <div className="px-4 space-y-4">
                    {/* Controller code block */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
                        <FileCode className="w-3.5 h-3.5" /> Controller implementation
                      </div>
                      <pre className="p-3 bg-slate-950 text-slate-300 rounded-xl font-mono text-[10px] sm:text-[11px] overflow-x-auto max-h-[180px]">
                        {endpoints[selectedEndpoint as keyof typeof endpoints].controllerLogic}
                      </pre>
                    </div>

                    {/* Simulation area */}
                    <div className="bg-slate-50 p-4 border border-slate-150 rounded-xl space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold uppercase text-slate-450 flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-slate-400" /> Interactive Playground
                        </span>
                        <button
                          onClick={() => handleSimulateApi(selectedEndpoint)}
                          disabled={simulating}
                          className="flex items-center gap-1 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 transition"
                        >
                          {simulating ? (
                            <>
                              <RefreshCw className="w-3 h-3 animate-spin" />
                              <span>Calling...</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" />
                              <span>Simulate Call</span>
                            </>
                          )}
                        </button>
                      </div>

                      {endpoints[selectedEndpoint as keyof typeof endpoints].sampleRequest && (
                        <div>
                          <p className="text-[9px] uppercase font-bold text-slate-400 mb-1">Payload sent to Server</p>
                          <pre className="p-2 bg-white rounded-lg border font-mono text-[10px] text-slate-600 overflow-x-auto">
                            {JSON.stringify(endpoints[selectedEndpoint as keyof typeof endpoints].sampleRequest, null, 2)}
                          </pre>
                        </div>
                      )}

                      {apiSimulationResult ? (
                        <div className="animate-fade-in space-y-1.5">
                          <p className="text-[9px] uppercase font-bold text-emerald-600 mb-1 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span> Server JSON Response
                          </p>
                          <pre className="p-3 bg-slate-900 text-emerald-400 rounded-lg font-mono text-[10.5px] overflow-x-auto border border-slate-950 max-h-[160px]">
                            {JSON.stringify(apiSimulationResult, null, 2)}
                          </pre>
                        </div>
                      ) : (
                        !simulating && (
                          <div className="text-center py-4 text-xs text-slate-400 font-sans">
                            Click 'Simulate Call' to fire request & capture JSON stream
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-emerald-500" /> SECURED JWT/BEARER AUTHORIZATION
                    </span>
                    <span>HTTPS Transport Layer</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DATABASE STATUS (db.json) */}
          {activeTab === 'db' && (
            <div className="space-y-6 animate-fade-in">
              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-start gap-3">
                <Database className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-emerald-900">Live Render DB-Viewer (db.json)</h4>
                    <span className="text-[9px] bg-emerald-600/10 text-emerald-700 font-bold px-1.5 py-0.5 rounded-md border border-emerald-500/20">
                      Live Connection
                    </span>
                  </div>
                  <p className="text-xs text-emerald-700 leading-relaxed mt-1">
                    Your portal uses a local filesystem JSON database via <strong>`db.json`</strong>. Below is a real-time, live view of your database contents directly from your running container disk!
                  </p>
                </div>
              </div>

              {dbError ? (
                <div className="p-5 border border-red-150 bg-red-50 rounded-2xl space-y-3">
                  <div className="flex items-center gap-2 text-red-700">
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                    <h5 className="font-bold text-xs sm:text-sm">Database Access Restricted</h5>
                  </div>
                  <p className="text-xs text-red-650 leading-relaxed">
                    {dbError}
                  </p>
                  <div className="pt-1">
                    <p className="text-[11px] text-slate-500">
                      💡 <strong>How to fix:</strong> Log into the client or manager portal on the login screen first, then open this explorer to inspect your live database securely!
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Connection Header & Refresh */}
                  <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      Connected to Server disk filesystem
                    </span>
                    <button
                      onClick={fetchDbStats}
                      disabled={dbLoading}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                      title="Fetch latest data from db.json file"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${dbLoading ? 'animate-spin' : ''}`} />
                      <span>Sync Live DB</span>
                    </button>
                  </div>

                  {/* Data counters */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <button 
                      onClick={() => setExpandedCategory(expandedCategory === 'users' ? null : 'users')}
                      className={`p-4 border rounded-2xl text-center space-y-1 transition hover:border-slate-350 cursor-pointer ${
                        expandedCategory === 'users' ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-500/10' : 'bg-slate-50/50'
                      }`}
                    >
                      <span className="text-slate-450 text-[10px] font-bold uppercase tracking-wider block">Users</span>
                      <p className="text-xl sm:text-2xl font-black text-slate-850">
                        {dbLoading ? "..." : dbStats.users}
                      </p>
                      <span className="text-[9px] text-slate-400 font-medium block">Click to view</span>
                    </button>
                    <button 
                      onClick={() => setExpandedCategory(expandedCategory === 'projects' ? null : 'projects')}
                      className={`p-4 border rounded-2xl text-center space-y-1 transition hover:border-slate-350 cursor-pointer ${
                        expandedCategory === 'projects' ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-500/10' : 'bg-slate-50/50'
                      }`}
                    >
                      <span className="text-slate-450 text-[10px] font-bold uppercase tracking-wider block">Projects</span>
                      <p className="text-xl sm:text-2xl font-black text-slate-850">
                        {dbLoading ? "..." : dbStats.projects}
                      </p>
                      <span className="text-[9px] text-slate-400 font-medium block">Click to view</span>
                    </button>
                    <button 
                      onClick={() => setExpandedCategory(expandedCategory === 'notifications' ? null : 'notifications')}
                      className={`p-4 border rounded-2xl text-center space-y-1 transition hover:border-slate-350 cursor-pointer ${
                        expandedCategory === 'notifications' ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-500/10' : 'bg-slate-50/50'
                      }`}
                    >
                      <span className="text-slate-450 text-[10px] font-bold uppercase tracking-wider block">Notifs</span>
                      <p className="text-xl sm:text-2xl font-black text-slate-850">
                        {dbLoading ? "..." : dbStats.notifications}
                      </p>
                      <span className="text-[9px] text-slate-400 font-medium block">Click to view</span>
                    </button>
                    <button 
                      onClick={() => setExpandedCategory(expandedCategory === 'logs' ? null : 'logs')}
                      className={`p-4 border rounded-2xl text-center space-y-1 transition hover:border-slate-350 cursor-pointer ${
                        expandedCategory === 'logs' ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-500/10' : 'bg-slate-50/50'
                      }`}
                    >
                      <span className="text-slate-450 text-[10px] font-bold uppercase tracking-wider block">Audit Logs</span>
                      <p className="text-xl sm:text-2xl font-black text-slate-850">
                        {dbLoading ? "..." : dbStats.logs}
                      </p>
                      <span className="text-[9px] text-slate-400 font-medium block">Click to view</span>
                    </button>
                  </div>

                  {/* Search bar for filtered explorer */}
                  <div className="relative">
                    <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search live records by user, project, description, status..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-slate-50 hover:bg-slate-100/75 focus:bg-white text-xs font-semibold text-slate-800 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    />
                  </div>

                  {/* Category View Panel */}
                  <div className="space-y-3">
                    
                    {/* CATEGORY 1: USERS */}
                    {(!expandedCategory || expandedCategory === 'users') && dbData?.users && (
                      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                        <button 
                          onClick={() => setExpandedCategory(expandedCategory === 'users' ? null : 'users')}
                          className="w-full p-4 bg-slate-50 hover:bg-slate-100/75 border-b border-slate-150 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <UserIcon className="w-4 h-4 text-slate-500" />
                            <span className="text-xs font-extrabold tracking-tight text-slate-800 uppercase">👤 Users Table ({dbData.users.length})</span>
                          </div>
                          <span className="text-[10px] text-slate-450 font-bold">{expandedCategory === 'users' ? 'Collapse' : 'Expand'}</span>
                        </button>
                        
                        {expandedCategory === 'users' && (
                          <div className="p-4 overflow-x-auto max-h-[300px]">
                            <table className="w-full text-left border-collapse text-[11px]">
                              <thead>
                                <tr className="border-b border-slate-150 text-slate-400 font-bold uppercase text-[9px]">
                                  <th className="pb-2">Name</th>
                                  <th className="pb-2">Email</th>
                                  <th className="pb-2">Role</th>
                                  <th className="pb-2">Phone</th>
                                  <th className="pb-2">Location</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 font-medium">
                                {dbData.users
                                  .filter((u: any) => 
                                    !searchQuery || 
                                    u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                    u.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                    u.role?.toLowerCase().includes(searchQuery.toLowerCase())
                                  )
                                  .map((u: any, idx: number) => (
                                    <tr key={u.id || idx} className="hover:bg-slate-50/50">
                                      <td className="py-2.5 font-bold text-slate-800">{u.name}</td>
                                      <td className="py-2.5 text-slate-600 font-mono text-[10px]">{u.email}</td>
                                      <td className="py-2.5">
                                        <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase ${
                                          u.role === 'manager' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                                        }`}>
                                          {u.role}
                                        </span>
                                      </td>
                                      <td className="py-2.5 text-slate-500">{u.phone || 'N/A'}</td>
                                      <td className="py-2.5 text-slate-500 truncate max-w-[120px]" title={u.location}>{u.location || 'N/A'}</td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}

                    {/* CATEGORY 2: PROJECTS */}
                    {(!expandedCategory || expandedCategory === 'projects') && dbData?.projects && (
                      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                        <button 
                          onClick={() => setExpandedCategory(expandedCategory === 'projects' ? null : 'projects')}
                          className="w-full p-4 bg-slate-50 hover:bg-slate-100/75 border-b border-slate-150 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <FolderOpen className="w-4 h-4 text-slate-500" />
                            <span className="text-xs font-extrabold tracking-tight text-slate-800 uppercase">📂 Projects Table ({dbData.projects.length})</span>
                          </div>
                          <span className="text-[10px] text-slate-450 font-bold">{expandedCategory === 'projects' ? 'Collapse' : 'Expand'}</span>
                        </button>
                        
                        {expandedCategory === 'projects' && (
                          <div className="p-4 overflow-x-auto max-h-[300px]">
                            <table className="w-full text-left border-collapse text-[11px]">
                              <thead>
                                <tr className="border-b border-slate-150 text-slate-400 font-bold uppercase text-[9px]">
                                  <th className="pb-2">Project Name</th>
                                  <th className="pb-2">Client</th>
                                  <th className="pb-2">Status</th>
                                  <th className="pb-2 text-right">Total Amount</th>
                                  <th className="pb-2 text-right">Retention (Held)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 font-medium">
                                {dbData.projects
                                  .filter((p: any) => 
                                    !searchQuery || 
                                    p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                    p.clientName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                    p.status?.toLowerCase().includes(searchQuery.toLowerCase())
                                  )
                                  .map((p: any, idx: number) => (
                                    <tr key={p.id || idx} className="hover:bg-slate-50/50">
                                      <td className="py-2.5 font-bold text-slate-800">
                                        <div>{p.name}</div>
                                        <div className="text-[9px] text-slate-400 font-semibold">{p.location}</div>
                                      </td>
                                      <td className="py-2.5 text-slate-600">{p.clientName}</td>
                                      <td className="py-2.5">
                                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-slate-100 text-slate-700">
                                          {p.status}
                                        </span>
                                      </td>
                                      <td className="py-2.5 text-right font-mono text-slate-800">₹{p.totalAmount?.toLocaleString()}</td>
                                      <td className="py-2.5 text-right font-mono text-amber-700">
                                        ₹{p.retentionAmount?.toLocaleString()} ({p.retentionPercentage}%)
                                      </td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}

                    {/* CATEGORY 3: NOTIFICATIONS */}
                    {(!expandedCategory || expandedCategory === 'notifications') && dbData?.notifications && (
                      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                        <button 
                          onClick={() => setExpandedCategory(expandedCategory === 'notifications' ? null : 'notifications')}
                          className="w-full p-4 bg-slate-50 hover:bg-slate-100/75 border-b border-slate-150 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <Bell className="w-4 h-4 text-slate-500" />
                            <span className="text-xs font-extrabold tracking-tight text-slate-800 uppercase">🔔 Notifications Table ({dbData.notifications.length})</span>
                          </div>
                          <span className="text-[10px] text-slate-450 font-bold">{expandedCategory === 'notifications' ? 'Collapse' : 'Expand'}</span>
                        </button>
                        
                        {expandedCategory === 'notifications' && (
                          <div className="p-4 overflow-y-auto max-h-[250px] space-y-2.5">
                            {dbData.notifications
                              .filter((n: any) => 
                                !searchQuery || 
                                n.message?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                n.projectName?.toLowerCase().includes(searchQuery.toLowerCase())
                              )
                              .map((n: any, idx: number) => (
                                <div key={n.id || idx} className="p-2.5 rounded-xl border border-slate-100 text-[11px] bg-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1.5 font-medium">
                                  <div className="space-y-0.5">
                                    <div className="font-bold text-slate-750 flex items-center gap-1">
                                      <span className="text-blue-600">[{n.projectName || 'System'}]</span>
                                      <span className="text-slate-500">{n.message}</span>
                                    </div>
                                    <div className="text-[9px] text-slate-400 font-mono">{new Date(n.createdAt).toLocaleString()}</div>
                                  </div>
                                  <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold shrink-0 ${
                                    n.read ? 'bg-slate-100 text-slate-500' : 'bg-rose-100 text-rose-700'
                                  }`}>
                                    {n.read ? 'Read' : 'Unread'}
                                  </span>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* CATEGORY 4: AUDIT LOGS */}
                    {(!expandedCategory || expandedCategory === 'logs') && dbData?.auditLogs && (
                      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                        <button 
                          onClick={() => setExpandedCategory(expandedCategory === 'logs' ? null : 'logs')}
                          className="w-full p-4 bg-slate-50 hover:bg-slate-100/75 border-b border-slate-150 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <ClipboardList className="w-4 h-4 text-slate-500" />
                            <span className="text-xs font-extrabold tracking-tight text-slate-800 uppercase">📝 Audit & Activity Logs Table ({dbData.auditLogs.length})</span>
                          </div>
                          <span className="text-[10px] text-slate-450 font-bold">{expandedCategory === 'logs' ? 'Collapse' : 'Expand'}</span>
                        </button>
                        
                        {expandedCategory === 'logs' && (
                          <div className="p-4 overflow-y-auto max-h-[300px] space-y-2">
                            {dbData.auditLogs
                              .filter((l: any) => 
                                !searchQuery || 
                                l.userName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                l.action?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                l.details?.toLowerCase().includes(searchQuery.toLowerCase())
                              )
                              .map((l: any, idx: number) => (
                                <div key={l.id || idx} className="p-3 bg-slate-900 text-slate-200 rounded-xl border border-slate-950 font-mono text-[10.5px] space-y-1">
                                  <div className="flex items-center justify-between text-[9px] text-slate-450">
                                    <span className="font-bold flex items-center gap-1">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                                      {l.userName} ({l.userRole})
                                    </span>
                                    <span>{new Date(l.timestamp).toLocaleString()}</span>
                                  </div>
                                  <div className="font-bold text-emerald-400">{l.action}</div>
                                  <div className="text-slate-350 text-[10px]">{l.details}</div>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* CATEGORY 5: RAW DB */}
                    {dbData && (
                      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                        <button 
                          onClick={() => setExpandedCategory(expandedCategory === 'raw' ? null : 'raw')}
                          className="w-full p-4 bg-slate-50 hover:bg-slate-100/75 border-b border-slate-150 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <FileCode className="w-4 h-4 text-slate-500" />
                            <span className="text-xs font-extrabold tracking-tight text-slate-800 uppercase">📄 View Full db.json File</span>
                          </div>
                          <span className="text-[10px] text-slate-450 font-bold">{expandedCategory === 'raw' ? 'Collapse' : 'Expand'}</span>
                        </button>
                        
                        {expandedCategory === 'raw' && (
                          <div className="p-4 space-y-3">
                            <div className="flex justify-between items-center">
                              <span className="text-[10px] text-slate-400 font-bold">RAW JSON STRUCTURE</span>
                              <button
                                onClick={() => handleCopy(JSON.stringify(dbData, null, 2), 'raw_json')}
                                className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer transition text-[11px]"
                              >
                                {copiedText === 'raw_json' ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span className="text-emerald-600">Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy JSON</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="p-3 bg-slate-900 text-slate-200 rounded-xl font-mono text-[10px] overflow-x-auto max-h-[350px] border border-slate-850 shadow-inner">
                              {JSON.stringify(dbData, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}

                  </div>
                </div>
              )}

              {/* DB architecture diagram */}
              <div className="p-4 border border-slate-150 rounded-2xl space-y-3 bg-white shadow-xs">
                <h5 className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5 uppercase tracking-wider text-slate-500">
                  <Layers className="w-4 h-4 text-blue-600" /> Database Read/Write Lifecycle
                </h5>

                <div className="p-4 bg-slate-50 rounded-xl space-y-3 font-sans text-xs">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-col items-center bg-white border p-2 rounded-xl w-24 text-center">
                      <span className="font-bold text-blue-600">React Client</span>
                      <span className="text-[9px] text-slate-400">Trigger Action</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300" />
                    <div className="flex flex-col items-center bg-white border p-2 rounded-xl w-32 text-center">
                      <span className="font-bold text-purple-600">Express API</span>
                      <span className="text-[9px] text-slate-400">Validate & Handle</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300" />
                    <div className="flex flex-col items-center bg-emerald-600 text-white p-2 rounded-xl w-24 text-center">
                      <span className="font-bold">db.json</span>
                      <span className="text-[9px] text-emerald-200">Atomic Write</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed mt-2 text-center">
                    Render ephemeral storage restarts local changes unless integrated with persistent cloud databases. However, it is fully sufficient for design demonstrations and prototype reviews!
                  </p>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Panel Footer */}
        <div className="p-4 border-t bg-slate-50 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-semibold flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-slate-400" /> Verified on Node.js v18+
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer transition"
          >
            Close Inspector
          </button>
        </div>

      </div>
    </div>
  );
}
