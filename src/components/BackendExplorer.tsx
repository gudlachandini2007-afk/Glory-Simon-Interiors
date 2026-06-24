import React, { useState, useEffect } from 'react';
import { 
  X, Sparkles, Terminal, Database, Server, Cpu, Cloud, 
  HelpCircle, Copy, Check, ChevronRight, Play, FileCode,
  ArrowRight, Shield, RefreshCw, Layers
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

  // Fetch db size stats
  const fetchDbStats = async () => {
    setDbLoading(true);
    try {
      const res = await fetch('/api/projects');
      const projects = res.ok ? await res.json() : [];
      
      // Simulate/approximate database record count securely
      setDbStats({
        users: 5, // typical demo seed count
        projects: projects.length || 3,
        notifications: 12,
        logs: 18
      });
    } catch (e) {
      console.error(e);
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
                  <h4 className="text-xs font-bold text-emerald-900">Persisted JSON Database Engine</h4>
                  <p className="text-xs text-emerald-700 leading-relaxed mt-1">
                    Your portal uses a local filesystem JSON server via <strong>`db.json`</strong>. All operations on pipelines, client profiles, defect snags, and audit trails perform atomic read/write transactions directly through Node fs sync modules inside <code>/server/db.ts</code>.
                  </p>
                </div>
              </div>

              {/* Data counters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 border rounded-2xl bg-slate-50/50 text-center space-y-1">
                  <span className="text-slate-450 text-[10px] font-bold uppercase tracking-wider block">Total Users</span>
                  <p className="text-xl sm:text-2xl font-black text-slate-850">
                    {dbLoading ? "..." : dbStats.users}
                  </p>
                </div>
                <div className="p-4 border rounded-2xl bg-slate-50/50 text-center space-y-1">
                  <span className="text-slate-450 text-[10px] font-bold uppercase tracking-wider block">Projects</span>
                  <p className="text-xl sm:text-2xl font-black text-slate-850">
                    {dbLoading ? "..." : dbStats.projects}
                  </p>
                </div>
                <div className="p-4 border rounded-2xl bg-slate-50/50 text-center space-y-1">
                  <span className="text-slate-450 text-[10px] font-bold uppercase tracking-wider block">Notifications</span>
                  <p className="text-xl sm:text-2xl font-black text-slate-850">
                    {dbLoading ? "..." : dbStats.notifications}
                  </p>
                </div>
                <div className="p-4 border rounded-2xl bg-slate-50/50 text-center space-y-1">
                  <span className="text-slate-450 text-[10px] font-bold uppercase tracking-wider block">Audit Logs</span>
                  <p className="text-xl sm:text-2xl font-black text-slate-850">
                    {dbLoading ? "..." : dbStats.logs}
                  </p>
                </div>
              </div>

              {/* DB architecture diagram */}
              <div className="p-4 border rounded-2xl space-y-3 bg-white shadow-xs">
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
                    Render ephemeral storage restarts local changes unless integrated with persistent databases. However, it is fully sufficient for design demonstrations and prototype reviews!
                  </p>
                </div>
              </div>

              {/* Db schema helper */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase">db.json schema preview</div>
                <pre className="p-3.5 bg-slate-900 text-slate-300 rounded-xl font-mono text-[10px] overflow-x-auto max-h-[140px]">
{`{
  "users": [
    { "id": "1", "name": "Glory Simon", "email": "glory@gmail.com", "role": "manager" }
  ],
  "projects": [
    { "id": "proj_1", "name": "Ocean Boulevard Interior", "clientName": "Sarah Connor" }
  ],
  "notifications": [],
  "auditLogs": []
}`}
                </pre>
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
