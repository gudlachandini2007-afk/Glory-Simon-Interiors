import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

import { 
  readDB, 
  writeDB, 
  logAction, 
  pushNotification 
} from "./server/db.js";
import { 
  Project, 
  Milestone, 
  SnagItem, 
  Document, 
  User 
} from "./src/types";

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

// Set up support for larger JSON payloads (important for base64 file uploads)
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Create the uploads and assets folder if they do not exist
const uploadsDir = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve uploaded files statically
app.use("/uploads", express.static(uploadsDir));

// Keep track of active logins (in-memory mock sessions)
const activeSessions = new Map<string, User>();

// Lazy initialize Gemini client
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
      aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    }
  }
  return aiClient;
}

// ================= PRIVATE MIDDLEWARE =================
// Simple auth verification from header
const authenticateToken = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  
  if (!token) {
    res.status(401).json({ error: "Access token missing" });
    return;
  }
  
  const user = activeSessions.get(token);
  if (!user) {
    res.status(403).json({ error: "Session expired or invalid" });
    return;
  }
  
  (req as any).user = user;
  next();
};

// ================= API ROUTES FIRST =================

// Auth Route: Login
app.post("/api/auth/login", (req, res) => {
  const { email, password, role } = req.body;
  if (!email || !password || !role) {
    res.status(400).json({ error: "Email, password, and role are required" });
    return;
  }

  const db = readDB();
  const matchedUser = db.users.find(
    u => u.email.toLowerCase() === email.toLowerCase() && u.role === role
  );

  if (!matchedUser) {
    res.status(401).json({ error: "Invalid credentials for chosen role" });
    return;
  }

  // Validate password - default to "password" if not explicitly stored
  const expectedPassword = matchedUser.password || "password";
  if (expectedPassword !== password) {
    res.status(401).json({ error: "Incorrect password. Please verify and try again." });
    return;
  }

  // Simple token generation
  const sessionToken = `session_${matchedUser.id}_${Date.now()}`;
  activeSessions.set(sessionToken, matchedUser);

  res.json({
    token: sessionToken,
    user: matchedUser
  });
});

// Auth Route: Sign Up
app.post("/api/auth/signup", (req, res) => {
  const { email, name, password, role, phone, location } = req.body;
  if (!email || !name || !password || !role) {
    res.status(400).json({ error: "Required fields are missing" });
    return;
  }

  const db = readDB();
  const exists = db.users.some(u => u.email.toLowerCase() === email.toLowerCase());
  if (exists) {
    res.status(400).json({ error: "A user with this email already exists" });
    return;
  }

  const newUser: User = {
    id: `usr_${Date.now()}`,
    email,
    name,
    role,
    phone,
    location,
    password,
    createdAt: new Date().toISOString()
  };

  db.users.push(newUser);
  writeDB(db);

  const sessionToken = `session_${newUser.id}_${Date.now()}`;
  activeSessions.set(sessionToken, newUser);

  res.status(201).json({
    token: sessionToken,
    user: newUser
  });
});

// Auth Route: Recover Forgotten Password (Retrieve/See Current)
app.post("/api/auth/recover-password", (req, res) => {
  const { email, role } = req.body;
  if (!email || !role) {
    res.status(400).json({ error: "Email and role are required" });
    return;
  }

  const db = readDB();
  const matchedUser = db.users.find(
    u => u.email.toLowerCase() === email.toLowerCase() && u.role === role
  );

  if (!matchedUser) {
    res.status(404).json({ error: "Account not found for specified email and portal role." });
    return;
  }

  const password = matchedUser.password || "password";
  res.json({ password, name: matchedUser.name });
});

// Auth Route: Reset Password (Create New Password)
app.post("/api/auth/reset-password", (req, res) => {
  const { email, role, newPassword } = req.body;
  if (!email || !role || !newPassword) {
    res.status(400).json({ error: "Email, role, and new password are required" });
    return;
  }

  const db = readDB();
  const userIndex = db.users.findIndex(
    u => u.email.toLowerCase() === email.toLowerCase() && u.role === role
  );

  if (userIndex === -1) {
    res.status(404).json({ error: "Account not found for specified email and portal role." });
    return;
  }

  db.users[userIndex].password = newPassword;
  writeDB(db);

  // Clear any active sessions for this user to force re-login
  const userId = db.users[userIndex].id;
  for (const [token, sessionUser] of activeSessions.entries()) {
    if (sessionUser.id === userId) {
      activeSessions.delete(token);
    }
  }

  res.json({ success: true, message: "Password updated successfully!" });
});

// Auth Route: Profile / Validate
app.get("/api/auth/me", (req, res) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) {
    res.status(401).json({ error: "Token not found" });
    return;
  }
  const user = activeSessions.get(token);
  if (!user) {
    res.status(401).json({ error: "Invalid session" });
    return;
  }
  res.json({ user });
});

// Logs Out Service
app.post("/api/auth/logout", (req, res) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (token) {
    activeSessions.delete(token);
  }
  res.json({ success: true, message: "Logged out successfully" });
});

// Admin Route: Securely retrieve raw DB dump for live Render DB-Viewer (BackendExplorer)
app.get("/api/admin/db", authenticateToken, (req, res) => {
  const db = readDB();
  res.json(db);
});

// Projects: Get pipeline (Clients see only theirs, Managers see all)
app.get("/api/projects", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  const db = readDB();

  if (user.role === "manager") {
    res.json(db.projects);
  } else {
    // Client sees only projects assigned to their client email/id
    const clientProjects = db.projects.filter(p => p.clientId === user.id);
    res.json(clientProjects);
  }
});

// Projects: Create a new project (Manager only)
app.post("/api/projects", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  if (user.role !== "manager") {
    res.status(403).json({ error: "Manager permissions required" });
    return;
  }

  const { name, clientEmail, location, totalAmount, retentionPercentage, retentionReleaseMonths } = req.body;
  if (!name || !clientEmail || !location || !totalAmount) {
    res.status(400).json({ error: "Required fields missing" });
    return;
  }

  const db = readDB();
  // Lookup client
  const client = db.users.find(u => u.email.toLowerCase() === clientEmail.toLowerCase() && u.role === "client");
  if (!client) {
    res.status(404).json({ error: "Client with this email was not found. Please verify they are registered first." });
    return;
  }

  const projectId = `proj_${Date.now()}`;
  const totalVal = parseFloat(totalAmount);
  const retPercent = parseInt(retentionPercentage) || 5;
  const retAmount = totalVal * (retPercent / 100);

  // Retention release date (typically project completion date + defect liability month wait)
  const waitMonths = parseInt(retentionReleaseMonths) || 12;
  const retentionDate = new Date();
  retentionDate.setMonth(retentionDate.getMonth() + waitMonths);

  const newProject: Project = {
    id: projectId,
    name,
    location,
    clientId: client.id,
    clientName: client.name,
    managerName: user.name,
    status: "Initiated",
    totalAmount: totalVal,
    retentionPercentage: retPercent,
    retentionAmount: retAmount,
    retentionReleased: false,
    retentionReleaseDate: retentionDate.toISOString(),
    punchListCleared: false,
    createdAt: new Date().toISOString()
  };

  db.projects.push(newProject);

  // Initialize standard 6-stage milestones for interior workflow
  const milestoneWeights = [15, 15, 20, 30, 10, 10]; // Sums up to 100%
  const milestoneNames = [
    "Inception, Theme & Space Planning",
    "Plumbing, Civil Alterations & Demolition",
    "False Ceiling & Electrical Concealment",
    "Premium Woodwork, Cabinetry & Veneers",
    "Finishing, Wall Treatment & Lighting Trim",
    "Handover Inspection, Punch List & Defect liability"
  ];

  const projectMilestones: Milestone[] = milestoneNames.map((mName, index) => {
    const layer = index + 1;
    const weight = milestoneWeights[index];
    const portionVal = totalVal * (weight / 100);

    return {
      id: `ms_${projectId}_${layer}`,
      projectId,
      name: mName,
      stageOrder: layer,
      weightage: weight,
      invoiceAmount: portionVal,
      invoiceNumber: null,
      status: "Pending",
      dueDate: new Date(Date.now() + layer * 15 * 24 * 60 * 60 * 1000).toISOString(),
      paidDate: null,
      isRetentionApplicable: true,
      retentionHeld: portionVal * (retPercent / 100),
      createdAt: new Date().toISOString()
    };
  });

  db.milestones.push(...projectMilestones);
  writeDB(db);

  logAction(
    user.id,
    user.name,
    "manager",
    projectId,
    name,
    "Project Formed",
    `Created project with 10% retention rule, release scheduled on ${retentionDate.toLocaleDateString()}.`
  );

  pushNotification(
    client.id,
    projectId,
    name,
    `New Glory Simon Interiors project "${name}" has been established with your design team. Welcome!`,
    "info"
  );

  res.status(201).json({ project: newProject, milestones: projectMilestones });
});

// Update project status (Manager only)
app.put("/api/projects/:id/status", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  if (user.role !== "manager") {
    res.status(403).json({ error: "Manager permissions required" });
    return;
  }

  const { status } = req.body;
  if (!status) {
    res.status(400).json({ error: "Status is required" });
    return;
  }

  const db = readDB();
  const projectIdx = db.projects.findIndex(p => p.id === req.params.id);
  if (projectIdx === -1) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  const oldStatus = db.projects[projectIdx].status;
  db.projects[projectIdx].status = status;
  const project = db.projects[projectIdx];

  writeDB(db);

  logAction(
    user.id,
    user.name,
    "manager",
    project.id,
    project.name,
    "Status Changed",
    `Shifted project phase from '${oldStatus}' to '${status}'.`
  );

  pushNotification(
    project.clientId,
    project.id,
    project.name,
    `Your project stage is officially in "${status}". View the breakdown in your client portal.`,
    "info"
  );

  res.json(project);
});

// Get Milestones for project
app.get("/api/projects/:id/milestones", authenticateToken, (req, res) => {
  const db = readDB();
  const projectMilestones = db.milestones.filter(m => m.projectId === req.params.id);
  // Sort by stageOrder chronological index
  projectMilestones.sort((a,b) => a.stageOrder - b.stageOrder);
  res.json(projectMilestones);
});

// Raising invoice for Milestone / Confirming payment
app.put("/api/milestones/:id", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  const { status, invoiceNumber, paidDate, beforePhotoUrl, afterPhotoUrl, beforePhotoBase64, beforePhotoName, afterPhotoBase64, afterPhotoName } = req.body;
  
  const db = readDB();
  const index = db.milestones.findIndex(m => m.id === req.params.id);
  if (index === -1) {
    res.status(404).json({ error: "Milestone status update failed" });
    return;
  }

  const milestone = db.milestones[index];
  const project = db.projects.find(p => p.id === milestone.projectId);

  if (!project) {
    res.status(404).json({ error: "Associated project not found" });
    return;
  }

  // Authorize: Client can only update to "Paid" if paying, or manager can invoice/pay.
  if (user.role === "client" && status !== "Paid" && milestone.status !== "Invoiced") {
    res.status(403).json({ error: "Clients can only record payments for invoiced milestones." });
    return;
  }

  const prevStatus = milestone.status;
  if (status) {
    milestone.status = status;
  }

  if (beforePhotoUrl !== undefined) milestone.beforePhotoUrl = beforePhotoUrl;
  if (afterPhotoUrl !== undefined) milestone.afterPhotoUrl = afterPhotoUrl;

  if (beforePhotoBase64 && beforePhotoName) {
    try {
      const safeName = `before_${Date.now()}_${beforePhotoName.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
      const filePath = path.join(uploadsDir, safeName);
      const cleanBase64 = beforePhotoBase64.includes(";base64,") 
        ? beforePhotoBase64.split(";base64,")[1] 
        : beforePhotoBase64;
      fs.writeFileSync(filePath, Buffer.from(cleanBase64, "base64"));
      milestone.beforePhotoUrl = `/uploads/${safeName}`;
      
      logAction(
        user.id,
        user.name,
        user.role,
        project.id,
        project.name,
        "Milestone Photo Upload",
        `Uploaded construction progress photo for stage ${milestone.stageOrder} ('${milestone.name}').`
      );
    } catch (err) {
      console.error("Failed to save construction photo:", err);
    }
  }

  if (afterPhotoBase64 && afterPhotoName) {
    try {
      const safeName = `after_${Date.now()}_${afterPhotoName.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
      const filePath = path.join(uploadsDir, safeName);
      const cleanBase64 = afterPhotoBase64.includes(";base64,") 
        ? afterPhotoBase64.split(";base64,")[1] 
        : afterPhotoBase64;
      fs.writeFileSync(filePath, Buffer.from(cleanBase64, "base64"));
      milestone.afterPhotoUrl = `/uploads/${safeName}`;
      
      logAction(
        user.id,
        user.name,
        user.role,
        project.id,
        project.name,
        "Milestone Photo Upload",
        `Uploaded completed stage render photo for stage ${milestone.stageOrder} ('${milestone.name}').`
      );
    } catch (err) {
      console.error("Failed to save render photo:", err);
    }
  }

  if (status === "Invoiced") {
    milestone.invoiceNumber = invoiceNumber || `INV-2026-${Math.floor(100 + Math.random() * 900)}`;
    logAction(
      user.id,
      user.name,
      user.role,
      project.id,
      project.name,
      "Milestone Invoiced",
      `Created Invoice ${milestone.invoiceNumber} for '${milestone.name}'. Retention deduction amount held: ₹${milestone.retentionHeld.toLocaleString()}.`
    );
    pushNotification(
      project.clientId,
      project.id,
      project.name,
      `Glory Simon Interiors posted Invoice ${milestone.invoiceNumber} for phase "${milestone.name}". Please process at your earliest convenience.`,
      "milestone"
    );
  } else if (status === "Paid") {
    milestone.paidDate = paidDate || new Date().toISOString();
    logAction(
      user.id,
      user.name,
      user.role,
      project.id,
      project.name,
      "Milestone Cleared",
      `Settled Milestone Invoice covering '${milestone.name}'. Received amount, retention deposit recorded.`
    );
    pushNotification(
      project.clientId,
      project.id,
      project.name,
      `Payment confirmation: ₹${milestone.invoiceAmount.toLocaleString()} has been received for "${milestone.name}". Thank you.`,
      "milestone"
    );
    pushNotification(
      db.users.find(u => u.role === "manager")?.id || "usr_mgr_1",
      project.id,
      project.name,
      `Client ${project.clientName} paid Invoice for "${milestone.name}". Milestone cleared successfully.`,
      "info"
    );

    // Auto status update: If ALL project milestones are Paid, set project status to "Completed"
    const allMilestones = db.milestones.filter(m => m.projectId === project.id);
    const allPaid = allMilestones.every(m => m.status === "Paid");
    if (allPaid) {
      project.status = "Completed";
    }
  }

  writeDB(db);
  res.json(milestone);
});

// Update retention release status (Manager only)
app.put("/api/projects/:id/retention-release", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  if (user.role !== "manager") {
    res.status(403).json({ error: "Manager permissions required" });
    return;
  }

  const { release } = req.body;
  const db = readDB();
  const projectIdx = db.projects.findIndex(p => p.id === req.params.id);
  
  if (projectIdx === -1) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  const project = db.projects[projectIdx];
  project.retentionReleased = !!release;

  if (release) {
    project.status = "Completed";
  }

  writeDB(db);

  logAction(
    user.id,
    user.name,
    "manager",
    project.id,
    project.name,
    "Retention Released",
    `Retention fund of ₹${project.retentionAmount.toLocaleString()} officially claimed and received. Defect Liability Period Certificate issued.`
  );

  pushNotification(
    project.clientId,
    project.id,
    project.name,
    `Glory Simon Interiors has successfully claimed the matching retention hold. The project is marked as Fully Settled!`,
    "retention"
  );

  res.json(project);
});

// Get Snags for project
app.get("/api/projects/:id/snags", authenticateToken, (req, res) => {
  const db = readDB();
  const snags = db.snagItems.filter(s => s.projectId === req.params.id);
  res.json(snags);
});

// Create Snag Item (Client or Manager)
app.post("/api/projects/:id/snags", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  const { description, roomLocation } = req.body;

  if (!description || !roomLocation) {
    res.status(400).json({ error: "Description and Room Location are required" });
    return;
  }

  const db = readDB();
  const project = db.projects.find(p => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  const newSnag: SnagItem = {
    id: `snag_${Date.now()}`,
    projectId: project.id,
    description,
    roomLocation,
    status: "Pending",
    reportedBy: `${user.role === 'manager' ? 'Manager' : 'Client'}: ${user.name}`,
    reportedAt: new Date().toISOString(),
    resolvedAt: null
  };

  db.snagItems.push(newSnag);

  // Mark project punchListCleared as false if newly added punch items
  project.punchListCleared = false;
  if (project.status === "Completed") {
    project.status = "Snag List Clearance";
  }

  writeDB(db);

  logAction(
    user.id,
    user.name,
    user.role,
    project.id,
    project.name,
    "Snag Added",
    `Reported snag in ${roomLocation}: "${description}".`
  );

  // Notify other party
  const targetAlertUserId = user.role === "manager" ? project.clientId : "usr_mgr_1";
  pushNotification(
    targetAlertUserId,
    project.id,
    project.name,
    `New defect reported in room: ${roomLocation} - ${description}. Please review snag logs.`,
    "alert"
  );

  res.status(201).json(newSnag);
});

// Update Snag status (Clear, In Progress)
app.put("/api/snags/:id", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  const { status } = req.body;

  if (!status) {
    res.status(400).json({ error: "Status is required" });
    return;
  }

  const db = readDB();
  const index = db.snagItems.findIndex(s => s.id === req.params.id);
  if (index === -1) {
    res.status(404).json({ error: "Snag item not found" });
    return;
  }

  const snag = db.snagItems[index];
  const project = db.projects.find(p => p.id === snag.projectId);

  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  const oldStatus = snag.status;
  snag.status = status;

  if (status === "Cleared") {
    snag.resolvedAt = new Date().toISOString();
  } else {
    snag.resolvedAt = null;
  }

  // Recalculate punch list status for project
  const allProjectSnags = db.snagItems.filter(s => s.projectId === project.id);
  const uncleared = allProjectSnags.filter(s => s.status !== "Cleared");
  project.punchListCleared = uncleared.length === 0;

  writeDB(db);

  logAction(
    user.id,
    user.name,
    user.role,
    project.id,
    project.name,
    "Snag Status Update",
    `Set defect snag "${snag.description}" resolved status to: ${status}.`
  );

  const targetAlertUserId = user.role === "manager" ? project.clientId : "usr_mgr_1";
  pushNotification(
    targetAlertUserId,
    project.id,
    project.name,
    `Snag update: defect reported in ${snag.roomLocation} is now marked "${status}".`,
    "info"
  );

  res.json(snag);
});

// Secure Documents Sharing list
app.get("/api/projects/:id/documents", authenticateToken, (req, res) => {
  const db = readDB();
  const docs = db.documents.filter(d => d.projectId === req.params.id);
  res.json(docs);
});

// Secure File Upload route (Takes base64 JSON upload to remain robust inside containers)
app.post("/api/projects/:id/documents", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  const { name, type, base64Data, fileName, fileSize } = req.body;

  if (!name || !type || !base64Data || !fileName) {
    res.status(400).json({ error: "Document credentials (name, type, file payload) missing" });
    return;
  }

  const db = readDB();
  const project = db.projects.find(p => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: "Project references invalid" });
    return;
  }

  try {
    // Write base64 string safely to a server disk file
    // Sanitise fileName to avoid folder path injection hacks
    const safeName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
    const filePath = path.join(uploadsDir, safeName);
    
    // Slice off metadata portion of data URL (e.g. "data:application/pdf;base64,")
    const cleanBase64 = base64Data.includes(";base64,") 
      ? base64Data.split(";base64,")[1] 
      : base64Data;

    fs.writeFileSync(filePath, Buffer.from(cleanBase64, "base64"));

    const documentRecord: Document = {
      id: `doc_${Date.now()}`,
      projectId: project.id,
      name,
      type,
      fileUrl: `/uploads/${safeName}`,
      fileName,
      fileSize: fileSize || "1.2 MB",
      uploadedBy: `${user.role === 'manager' ? 'Manager' : 'Client'}: ${user.name}`,
      uploadedAt: new Date().toISOString()
    };

    db.documents.push(documentRecord);
    writeDB(db);

    logAction(
      user.id,
      user.name,
      user.role,
      project.id,
      project.name,
      "Document Shared",
      `Shared layout/milestone file: "${name}" (${fileName}).`
    );

    const targetAlertUserId = user.role === "manager" ? project.clientId : "usr_mgr_1";
    pushNotification(
      targetAlertUserId,
      project.id,
      project.name,
      `A new document has been shared with you: "${name}" uploaded by ${user.name}.`,
      "info"
    );

    res.status(201).json(documentRecord);
  } catch (err: any) {
    console.error("File upload failed on disk write:", err);
    res.status(500).json({ error: `File save error: ${err.message}` });
  }
});

// Get notification center matching role
app.get("/api/notifications", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  const db = readDB();
  const myNotifications = db.notifications.filter(n => n.userId === user.id);
  res.json(myNotifications);
});

// Clear single alert
app.put("/api/notifications/:id/read", authenticateToken, (req, res) => {
  const db = readDB();
  const index = db.notifications.findIndex(n => n.id === req.params.id);
  if (index !== -1) {
    db.notifications[index].read = true;
    writeDB(db);
    res.json({ success: true });
    return;
  }
  res.status(404).json({ error: "Notification not found" });
});

// System wide audit trail (Manager only check)
app.get("/api/audit-logs", authenticateToken, (req, res) => {
  const user = (req as any).user as User;
  if (user.role !== "manager") {
    res.status(403).json({ error: "Manager permissions required" });
    return;
  }
  const db = readDB();
  res.json(db.auditLogs);
});

// ================= AI DYNAMIC TOOLS (GEMINI) =================

// Dynamic Reminder generator (Used by manager)
app.post("/api/ai/reminder", authenticateToken, async (req, res) => {
  const user = (req as any).user as User;
  if (user.role !== "manager") {
    res.status(403).json({ error: "Manager authentication is required" });
    return;
  }

  const { project, milestone, type } = req.body;
  if (!project || !milestone) {
    res.status(400).json({ error: "Project and Milestone data are required to generate reminder template" });
    return;
  }

  const client = getGeminiClient();

  try {
    if (!client) {
      // Return beautiful default template matching parameters if Gemini API Key not present
      const fallbackSubject = type === 'retention' 
        ? `Claim Request: Joint Completion Handover & Defect Liability Clearance - ${project.name}`
        : `Notification of Core Milestone Handover & Invoice Stage - ${milestone.name}`;

      const fallbackText = type === 'retention'
        ? `Dear ${project.clientName},\n\nWe hope you are loving your brand new space! Our record indicates the Defect Liability Period for ${project.name} reaches terminal status soon, with the release of the final retention fund holding (₹${project.retentionAmount.toLocaleString()}) on ${new Date(project.retentionReleaseDate).toLocaleDateString()}.\n\nAll snags have been addressed, and we would love to conduct our final punch list review together. Thank you for choosing Glory Simon Interiors!\n\nWarm regards,\nGlory Simon`
        : `Dear ${project.clientName},\n\nWe are excited to share that stage "${milestone.name}" of your interior renovation has was completed with standard quality standards. We have raised the Stage ${milestone.stageOrder} Invoice for payment.\n\nSummary:\n- Stage: ${milestone.name}\n- Portion Value: ₹${milestone.invoiceAmount.toLocaleString()}\n- Retention Deposited (held for DLP): ₹${milestone.retentionHeld.toLocaleString()}\n\nPlease verify details under your Glory Simon Interiors client portal. Thank you!\n\nRespectfully,\nGlory Simon`;

      res.json({ text: fallbackText, subject: fallbackSubject, isFallback: true });
      return;
    }

    // Build smart generative prompt
    let promptSubject = "";
    if (type === 'retention') {
      promptSubject = `Write an extremely professional, warm, yet assertive notification letter to client ${project.clientName} regarding the upcoming release date (${new Date(project.retentionReleaseDate).toLocaleDateString()}) of the ₹${project.retentionAmount.toLocaleString()} retention money held during the Defect Liability Period of their interior project "${project.name}" with Glory Simon Interiors. Mention that snags are being finalized and retention release forms require signature.`;
    } else {
      promptSubject = `Write a beautifully styled payment reminder notice to client ${project.clientName} for the milestone stage "${milestone.name}" which is currently in status "${milestone.status}". The invoice amount is ₹${milestone.invoiceAmount.toLocaleString()} and the 5% defect retention portion being held is ₹${milestone.retentionHeld.toLocaleString()}. Maintain a highly supportive, design-focused tone (Glory Simon Interiors) that keeps relations positive but requests processing of invoice dues.`;
    }

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: promptSubject,
      config: {
        systemInstruction: "You are Glory Simon, Director of Glory Simon Interiors. Write in a sophisticated, clear, and professional layout appropriate for high-end clients.",
      }
    });

    res.json({ text: response.text, subject: type === 'retention' ? 'Defect Liability Clearance & Retention Fund Claim' : 'Milestone Handover Payment Request', isFallback: false });
  } catch (err: any) {
    console.error("Gemini request failed:", err);
    res.status(500).json({ error: `AI compilation failed: ${err.message}` });
  }
});

// Explain project milestones, safety terms, and defect retention (Used by Client)
app.post("/api/ai/explain", authenticateToken, async (req, res) => {
  const { query, retentionPercent, projectPrice } = req.body;
  if (!query) {
    res.status(400).json({ error: "A query parameter is required" });
    return;
  }

  const client = getGeminiClient();

  try {
    if (!client) {
      // Solid fallback explanation of retention and milestones
      const genericResponse = `The defect liability period and payment milestones are crucial for ensuring high standards in premium projects:

- **What are milestones?**: We divide payments into small increments matching real work completions (typically 6 stages, e.g., electrical, modular cabinet assembly, finishing). This ensures transparency.
- **What is Retention?**: A small Portion (typically 5% to 10%) of each phase payment is temporarily kept by you, the client, until the project is fully handed over. This provides trust and security while defect snags or hairline plaster cracks are cleared during the follow-up period (Defect Liability).
- **Claim conditions**: After Glory Simon Interiors clears all snags reported on the punch list, the retention sum is claimed on the Defect Liability release date.

(Note: Configure the Gemini API secret to enable personalized interactive guidance from our smart AI Assistant!)`;
      
      res.json({ text: genericResponse, isFallback: true });
      return;
    }

    const customizedContext = `The client is currently customising an interior package with total value ₹${projectPrice || "100,000"} and retention hold of ${retentionPercent || "5"}%. Offer a clear, educational, reassuring explanation to the client's question: "${query}". Address them directly as our client Sarah / Robert, and validate how retention acts as a win-win trust mechanism for quality assurance with Glory Simon Interiors.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: customizedContext,
      config: {
        systemInstruction: "You are the friendly AI Design Assistant for Glory Simon Interiors. Keep explanations engaging, warm, simple, structured with bullet points, and free of complex legal jargon.",
      }
    });

    res.json({ text: response.text, isFallback: false });
  } catch (err: any) {
    console.error("Gemini explain error:", err);
    res.status(500).json({ error: `AI Assistant explanation error: ${err.message}` });
  }
});

// ================= SQL SCHEMATIC UTILITIES & EXPORTERS (Live RDBMS emulation) =================

function generateSQLDump(db: any): string {
  let sql = `-- ==========================================================\n`;
  sql += `-- GLORY SIMON INTERIORS - RELATIONAL SCHEMATIC DUMP\n`;
  sql += `-- Generated Live: ${new Date().toISOString()}\n`;
  sql += `-- Relational SQL Database: PostgreSQL Standard Syntax\n`;
  sql += `-- ==========================================================\n\n`;

  sql += `BEGIN;\n\n`;

  sql += `-- 1. CREATE ENUMS / CUSTOM DATA TYPES\n`;
  sql += `CREATE TYPE user_role AS ENUM ('client', 'manager');\n`;
  sql += `CREATE TYPE project_status AS ENUM ('Planning', 'Procurement & Execution', 'Defect Liability / Retention', 'Completed');\n`;
  sql += `CREATE TYPE milestone_status AS ENUM ('Pending', 'Invoiced', 'Paid');\n`;
  sql += `CREATE TYPE snag_status AS ENUM ('Pending', 'In-Progress', 'Cleared');\n`;
  sql += `CREATE TYPE document_type AS ENUM ('Layout Plan', 'Quotation', 'Site Photo', 'Contract');\n\n`;

  sql += `-- 2. CREATE SCHEMAS / TABLES WITH FOREIGN KEY RELATIONSHIPS\n`;
  sql += `CREATE TABLE users (\n`;
  sql += `    id VARCHAR(50) PRIMARY KEY,\n`;
  sql += `    email VARCHAR(100) UNIQUE NOT NULL,\n`;
  sql += `    name VARCHAR(100) NOT NULL,\n`;
  sql += `    role user_role NOT NULL,\n`;
  sql += `    phone VARCHAR(30),\n`;
  sql += `    location VARCHAR(200),\n`;
  sql += `    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP\n`;
  sql += `);\n\n`;

  sql += `CREATE TABLE projects (\n`;
  sql += `    id VARCHAR(50) PRIMARY KEY,\n`;
  sql += `    name VARCHAR(150) NOT NULL,\n`;
  sql += `    location VARCHAR(250),\n`;
  sql += `    client_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,\n`;
  sql += `    client_name VARCHAR(100),\n`;
  sql += `    manager_name VARCHAR(100),\n`;
  sql += `    status project_status DEFAULT 'Planning',\n`;
  sql += `    total_amount NUMERIC(12, 2) NOT NULL,\n`;
  sql += `    retention_percentage NUMERIC(5, 2) NOT NULL,\n`;
  sql += `    retention_amount NUMERIC(12, 2) NOT NULL,\n`;
  sql += `    retention_released BOOLEAN DEFAULT FALSE,\n`;
  sql += `    retention_release_date TIMESTAMP,\n`;
  sql += `    punch_list_cleared BOOLEAN DEFAULT FALSE,\n`;
  sql += `    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP\n`;
  sql += `);\n\n`;

  sql += `CREATE TABLE milestones (\n`;
  sql += `    id VARCHAR(50) PRIMARY KEY,\n`;
  sql += `    project_id VARCHAR(50) REFERENCES projects(id) ON DELETE CASCADE,\n`;
  sql += `    name VARCHAR(150) NOT NULL,\n`;
  sql += `    stage_order INTEGER NOT NULL,\n`;
  sql += `    weightage NUMERIC(5, 2) NOT NULL,\n`;
  sql += `    invoice_amount NUMERIC(12, 2) NOT NULL,\n`;
  sql += `    invoice_number VARCHAR(50),\n`;
  sql += `    status milestone_status DEFAULT 'Pending',\n`;
  sql += `    due_date TIMESTAMP,\n`;
  sql += `    paid_date TIMESTAMP,\n`;
  sql += `    is_retention_applicable BOOLEAN DEFAULT TRUE,\n`;
  sql += `    retention_held NUMERIC(12, 2) NOT NULL\n`;
  sql += `);\n\n`;

  sql += `CREATE TABLE snag_items (\n`;
  sql += `    id VARCHAR(50) PRIMARY KEY,\n`;
  sql += `    project_id VARCHAR(50) REFERENCES projects(id) ON DELETE CASCADE,\n`;
  sql += `    description TEXT NOT NULL,\n`;
  sql += `    room_location VARCHAR(100),\n`;
  sql += `    status snag_status DEFAULT 'Pending',\n`;
  sql += `    reported_by VARCHAR(100),\n`;
  sql += `    reported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,\n`;
  sql += `    resolved_at TIMESTAMP\n`;
  sql += `);\n\n`;

  sql += `CREATE TABLE documents (\n`;
  sql += `    id VARCHAR(50) PRIMARY KEY,\n`;
  sql += `    project_id VARCHAR(50) REFERENCES projects(id) ON DELETE CASCADE,\n`;
  sql += `    name VARCHAR(150) NOT NULL,\n`;
  sql += `    type VARCHAR(50) NOT NULL,\n`;
  sql += `    file_url TEXT NOT NULL,\n`;
  sql += `    uploaded_by VARCHAR(100),\n`;
  sql += `    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP\n`;
  sql += `);\n\n`;

  sql += `CREATE TABLE notifications (\n`;
  sql += `    id VARCHAR(50) PRIMARY KEY,\n`;
  sql += `    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,\n`;
  sql += `    text TEXT NOT NULL,\n`;
  sql += `    read BOOLEAN DEFAULT FALSE,\n`;
  sql += `    type VARCHAR(50),\n`;
  sql += `    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP\n`;
  sql += `);\n\n`;

  sql += `CREATE TABLE audit_logs (\n`;
  sql += `    id VARCHAR(50) PRIMARY KEY,\n`;
  sql += `    operator_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,\n`;
  sql += `    operator_name VARCHAR(100),\n`;
  sql += `    action VARCHAR(100) NOT NULL,\n`;
  sql += `    details TEXT,\n`;
  sql += `    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP\n`;
  sql += `);\n\n`;

  sql += `-- 3. POPULATE INITIAL APPLICATION RECORDS (DML)\n\n`;

  const sq = (str: any) => {
    if (str === undefined || str === null) return 'NULL';
    if (typeof str === 'boolean') return str ? 'TRUE' : 'FALSE';
    if (typeof str === 'number') return str.toString();
    return `'${String(str).replace(/'/g, "''")}'`;
  };

  sql += `-- == USERS ==\n`;
  (db.users || []).forEach((u: any) => {
    sql += `INSERT INTO users (id, email, name, role, phone, location, created_at) VALUES (${sq(u.id)}, ${sq(u.email)}, ${sq(u.name)}, ${sq(u.role)}, ${sq(u.phone)}, ${sq(u.location)}, ${sq(u.createdAt)});\n`;
  });
  sql += `\n`;

  sql += `-- == PROJECTS ==\n`;
  (db.projects || []).forEach((p: any) => {
    sql += `INSERT INTO projects (id, name, location, client_id, client_name, manager_name, status, total_amount, retention_percentage, retention_amount, retention_released, retention_release_date, punch_list_cleared, created_at) VALUES (${sq(p.id)}, ${sq(p.name)}, ${sq(p.location)}, ${sq(p.clientId)}, ${sq(p.clientName)}, ${sq(p.managerName)}, ${sq(p.status)}, ${sq(p.totalAmount)}, ${sq(p.retentionPercentage)}, ${sq(p.retentionAmount)}, ${sq(p.retentionReleased)}, ${sq(p.retentionReleaseDate)}, ${sq(p.punchListCleared)}, ${sq(p.createdAt)});\n`;
  });
  sql += `\n`;

  sql += `-- == MILESTONES ==\n`;
  (db.milestones || []).forEach((m: any) => {
    sql += `INSERT INTO milestones (id, project_id, name, stage_order, weightage, invoice_amount, invoice_number, status, due_date, paid_date, is_retention_applicable, retention_held) VALUES (${sq(m.id)}, ${sq(m.projectId)}, ${sq(m.name)}, ${sq(m.stageOrder)}, ${sq(m.weightage)}, ${sq(m.invoiceAmount)}, ${sq(m.invoiceNumber)}, ${sq(m.status)}, ${sq(m.dueDate)}, ${sq(m.paidDate)}, ${sq(m.isRetentionApplicable)}, ${sq(m.retentionHeld)});\n`;
  });
  sql += `\n`;

  sql += `-- == SNAG ITEMS ==\n`;
  (db.snagItems || []).forEach((s: any) => {
    sql += `INSERT INTO snag_items (id, project_id, description, room_location, status, reported_by, reported_at, resolved_at) VALUES (${sq(s.id)}, ${sq(s.projectId)}, ${sq(s.description)}, ${sq(s.roomLocation)}, ${sq(s.status)}, ${sq(s.reportedBy)}, ${sq(s.reportedAt)}, ${sq(s.resolvedAt)});\n`;
  });
  sql += `\n`;

  sql += `-- == DOCUMENTS ==\n`;
  (db.documents || []).forEach((d: any) => {
    sql += `INSERT INTO documents (id, project_id, name, type, file_url, uploaded_by, uploaded_at) VALUES (${sq(d.id)}, ${sq(d.projectId)}, ${sq(d.name)}, ${sq(d.type)}, ${sq(d.fileUrl)}, ${sq(d.uploadedBy)}, ${sq(d.uploadedAt)});\n`;
  });
  sql += `\n`;

  sql += `-- == NOTIFICATIONS ==\n`;
  (db.notifications || []).forEach((n: any) => {
    sql += `INSERT INTO notifications (id, user_id, text, read, type, created_at) VALUES (${sq(n.id)}, ${sq(n.userId)}, ${sq(n.text)}, ${sq(n.read)}, ${sq(n.type)}, ${sq(n.createdAt)});\n`;
  });
  sql += `\n`;

  sql += `-- == AUDIT LOGS ==\n`;
  (db.auditLogs || []).forEach((a: any) => {
    sql += `INSERT INTO audit_logs (id, operator_id, operator_name, action, details, timestamp) VALUES (${sq(a.id)}, ${sq(a.operatorId)}, ${sq(a.operatorName)}, ${sq(a.action)}, ${sq(a.details)}, ${sq(a.timestamp)});\n`;
  });
  sql += `\n`;

  sql += `COMMIT;\n`;

  return sql;
}

// Download raw generated backup SQL script
app.get("/api/db/export-sql", (req, res) => {
  try {
    const db = readDB();
    const sql = generateSQLDump(db);
    res.setHeader("Content-Type", "application/sql");
    res.setHeader("Content-Disposition", "attachment; filename=glory_simon_interiors_backup.sql");
    res.status(200).send(sql);
  } catch (err: any) {
    res.status(500).send(`-- SQL Export failed: ${err.message}`);
  }
});

// Interactive SQL Database Viewer Page Route
app.get("/db-viewer", (req, res) => {
  try {
    const db = readDB();
    const sqlScript = generateSQLDump(db);

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Glory Simon Interiors - Interactive SQL Database Console</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
  <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@450;600&family=Inter:wght@355;400;500;600;700&display=swap" rel="stylesheet">
  <style>
    body {
      font-family: 'Inter', sans-serif;
    }
    .font-brand {
      font-family: 'Space Grotesk', sans-serif;
    }
    .font-mono-code {
      font-family: 'JetBrains Mono', monospace;
    }
    .custom-shadow {
      box-shadow: 0 4px 20px -2px rgba(107, 70, 193, 0.12);
    }
  </style>
</head>
<body class="bg-[#F3F4F6] text-slate-805 min-h-screen">

  <header class="bg-indigo-900 text-white border-b border-indigo-950 py-4 px-6 md:px-10 sticky top-0 z-50 shadow-md">
    <div class="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="p-2.5 bg-indigo-850 border border-indigo-700 text-[#E6E6FA] rounded-2xl font-bold text-xl tracking-wider font-brand">
          GS
        </div>
        <div>
          <h1 class="text-lg md:text-xl font-extrabold font-brand tracking-tight">Glory Simon Interiors</h1>
          <p class="text-xs text-indigo-200">Interactive PostgreSQL Emulation Hub & Backup Vault</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <button onclick="window.location.reload()" class="p-2 px-4 text-xs font-bold bg-indigo-800 hover:bg-indigo-750 border border-indigo-700 text-white rounded-xl transition flex items-center gap-2">
          <i class="fa-solid fa-rotate"></i> Refresh State
        </button>
        <a href="/api/db/export-sql" class="p-2 px-4 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-indigo-950 rounded-xl transition flex items-center gap-2">
          <i class="fa-solid fa-cloud-arrow-down"></i> Export SQL Script
        </a>
      </div>
    </div>
  </header>

  <main class="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-8">
    
    <!-- Relational Quick Dashboard Indicators -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white p-5 rounded-2xl custom-shadow border border-indigo-50/50">
        <div class="flex items-center justify-between">
          <span class="text-xs uppercase font-extrabold text-slate-400 tracking-wider">Users (RDBMS)</span>
          <i class="fa-solid fa-users text-indigo-500 text-lg"></i>
        </div>
        <div class="text-3xl font-black text-indigo-950 mt-1 font-brand">${db.users?.length || 0}</div>
        <p class="text-[10px] text-slate-400 mt-1">Primary Keys (usr_...)</p>
      </div>

      <div class="bg-white p-5 rounded-2xl custom-shadow border border-indigo-50/50">
        <div class="flex items-center justify-between">
          <span class="text-xs uppercase font-extrabold text-slate-400 tracking-wider">Contracts Table</span>
          <i class="fa-solid fa-folder-open text-blue-500 text-lg"></i>
        </div>
        <div class="text-3xl font-black text-indigo-950 mt-1 font-brand">${db.projects?.length || 0}</div>
        <p class="text-[10px] text-slate-400 mt-1">Active Client Allocations</p>
      </div>

      <div class="bg-white p-5 rounded-2xl custom-shadow border border-indigo-50/50">
        <div class="flex items-center justify-between">
          <span class="text-xs uppercase font-extrabold text-slate-400 tracking-wider">Stages/Milestones</span>
          <i class="fa-solid fa-file-invoice text-emerald-500 text-lg"></i>
        </div>
        <div class="text-3xl font-black text-indigo-950 mt-1 font-brand">${db.milestones?.length || 0}</div>
        <p class="text-[10px] text-slate-400 mt-1">Financial Inception Ledger</p>
      </div>

      <div class="bg-white p-5 rounded-2xl custom-shadow border border-indigo-50/50">
        <div class="flex items-center justify-between">
          <span class="text-xs uppercase font-extrabold text-slate-400 tracking-wider">Defect Snags</span>
          <i class="fa-solid fa-triangle-exclamation text-amber-500 text-lg"></i>
        </div>
        <div class="text-3xl font-black text-indigo-950 mt-1 font-brand">${db.snagItems?.length || 0}</div>
        <p class="text-[10px] text-slate-400 mt-1">Issues Reported On Site</p>
      </div>
    </div>

    <!-- Active Navigation Console Tabs -->
    <div class="bg-white rounded-3xl custom-shadow border border-slate-150 overflow-hidden">
      <div class="border-b border-slate-100 bg-slate-50 flex flex-wrap">
        <button onclick="switchTab('erd')" id="tab-btn-erd" class="tab-btn px-6 py-4 text-xs font-bold border-b-2 border-indigo-650 text-indigo-650 flex items-center gap-2 transition">
          <i class="fa-solid fa-network-wired"></i> ER Schema Blueprint
        </button>
        <button onclick="switchTab('browse')" id="tab-btn-browse" class="tab-btn px-6 py-4 text-xs font-semibold border-b-2 border-transparent text-slate-500 hover:text-slate-900 flex items-center gap-2 transition">
          <i class="fa-solid fa-table"></i> Browse Live Tables
        </button>
        <button onclick="switchTab('sqlPlayground')" id="tab-btn-sqlPlayground" class="tab-btn px-6 py-4 text-xs font-semibold border-b-2 border-transparent text-slate-500 hover:text-slate-900 flex items-center gap-2 transition">
          <i class="fa-solid fa-terminal"></i> Interactive SQL Playground
        </button>
        <button onclick="switchTab('sqlScript')" id="tab-btn-sqlScript" class="tab-btn px-6 py-4 text-xs font-semibold border-b-2 border-transparent text-slate-500 hover:text-slate-900 flex items-center gap-2 transition">
          <i class="fa-solid fa-code"></i> Live Generated .SQL DDL Script
        </button>
      </div>

      <!-- Tab Content: ER SCHEMA -->
      <div id="tab-erd" class="p-6 md:p-8 space-y-6 tab-content-panel">
        <h3 class="text-lg font-black text-indigo-950 tracking-tight font-brand flex items-center gap-2">
          <i class="fa-solid fa-link text-indigo-600"></i> Relational Entity-Relationship Blueprint (RDBMS)
        </h3>
        <p class="text-xs text-slate-500 leading-relaxed max-w-4xl">
          Glory Simon design portal stores data with full transactional consistency. Below is our Relational DB Blueprint mapping primary keys, indices, and foreign key references:
        </p>

        <!-- Dynamic Relational ER Diagram boxes -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
          
          <!-- Users Table schema descriptor -->
          <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-slate-50">
            <div class="bg-indigo-900 text-white p-3 font-semibold text-xs font-mono-code flex items-center justify-between">
              <span>users</span>
              <span class="text-[9px] px-1.5 py-0.5 bg-indigo-800 text-[#E6E6FA] rounded-md border border-indigo-700">Table</span>
            </div>
            <div class="p-3.5 space-y-2 text-xs font-mono-code text-slate-700">
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="font-bold text-indigo-850">🔑 id [PK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>⚡ email [UNIQUE]</span>
                <span class="text-slate-450">VARCHAR(100)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>name</span>
                <span class="text-slate-450">VARCHAR(100)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>role</span>
                <span class="text-slate-450">user_role [ENUM]</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>phone</span>
                <span class="text-slate-450">VARCHAR(30)</span>
              </div>
              <div class="flex justify-between">
                <span>created_at</span>
                <span class="text-slate-450">TIMESTAMP</span>
              </div>
            </div>
          </div>

          <!-- Projects Table schema descriptor -->
          <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-slate-50">
            <div class="bg-indigo-900 text-white p-3 font-semibold text-xs font-mono-code flex items-center justify-between">
              <span>projects</span>
              <span class="text-[9px] px-1.5 py-0.5 bg-indigo-800 text-[#E6E6FA] rounded-md border border-indigo-700">Table</span>
            </div>
            <div class="p-3.5 space-y-2 text-xs font-mono-code text-slate-700">
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="font-bold text-indigo-850">🔑 id [PK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>name</span>
                <span class="text-slate-450">VARCHAR(150)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="text-emerald-700">🔗 client_id [FK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>status</span>
                <span class="text-slate-450">project_status</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>total_amount</span>
                <span class="text-slate-450">NUMERIC(12,2)</span>
              </div>
              <div class="flex justify-between">
                <span>retention_held</span>
                <span class="text-slate-450">NUMERIC(12,2)</span>
              </div>
            </div>
          </div>

          <!-- Milestones Table schema descriptor -->
          <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-slate-50">
            <div class="bg-indigo-900 text-white p-3 font-semibold text-xs font-mono-code flex items-center justify-between">
              <span>milestones</span>
              <span class="text-[9px] px-1.5 py-0.5 bg-indigo-800 text-[#E6E6FA] rounded-md border border-indigo-700">Table</span>
            </div>
            <div class="p-3.5 space-y-2 text-xs font-mono-code text-slate-700">
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="font-bold text-indigo-850">🔑 id [PK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="text-emerald-700">🔗 project_id [FK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>name</span>
                <span class="text-slate-450">VARCHAR(150)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>stage_order</span>
                <span class="text-slate-450">INTEGER</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>invoice_amount</span>
                <span class="text-slate-450">NUMERIC(12,2)</span>
              </div>
              <div class="flex justify-between">
                <span>status</span>
                <span class="text-slate-450">milestone_status</span>
              </div>
            </div>
          </div>

          <!-- Snags Table schema descriptor -->
          <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-slate-50">
            <div class="bg-indigo-900 text-white p-3 font-semibold text-xs font-mono-code flex items-center justify-between">
              <span>snag_items</span>
              <span class="text-[9px] px-1.5 py-0.5 bg-indigo-800 text-[#E6E6FA] rounded-md border border-indigo-700">Table</span>
            </div>
            <div class="p-3.5 space-y-2 text-xs font-mono-code text-slate-700">
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="font-bold text-indigo-850">🔑 id [PK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="text-emerald-700">🔗 project_id [FK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>description</span>
                <span class="text-slate-450">TEXT</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>room_location</span>
                <span class="text-slate-450">VARCHAR(100)</span>
              </div>
              <div class="flex justify-between">
                <span>status</span>
                <span class="text-slate-450">snag_status [ENUM]</span>
              </div>
            </div>
          </div>

          <!-- Documents Table schema descriptor -->
          <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-slate-50">
            <div class="bg-indigo-900 text-white p-3 font-semibold text-xs font-mono-code flex items-center justify-between">
              <span>documents</span>
              <span class="text-[9px] px-1.5 py-0.5 bg-indigo-800 text-[#E6E6FA] rounded-md border border-indigo-700">Table</span>
            </div>
            <div class="p-3.5 space-y-2 text-xs font-mono-code text-slate-700">
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="font-bold text-indigo-850">🔑 id [PK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="text-emerald-700">🔗 project_id [FK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>name</span>
                <span class="text-slate-450">VARCHAR(150)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>type</span>
                <span class="text-slate-450">document_type</span>
              </div>
              <div class="flex justify-between">
                <span>file_url</span>
                <span class="text-slate-450">TEXT</span>
              </div>
            </div>
          </div>

          <!-- Audit Log Table schema descriptor -->
          <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-slate-50">
            <div class="bg-indigo-900 text-white p-3 font-semibold text-xs font-mono-code flex items-center justify-between">
              <span>audit_logs</span>
              <span class="text-[9px] px-1.5 py-0.5 bg-indigo-800 text-[#E6E6FA] rounded-md border border-indigo-700">Table</span>
            </div>
            <div class="p-3.5 space-y-2 text-xs font-mono-code text-slate-700">
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="font-bold text-indigo-850">🔑 id [PK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span class="text-emerald-700">🔗 operator_id [FK]</span>
                <span class="text-slate-450">VARCHAR(50)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>operator_name</span>
                <span class="text-slate-450">VARCHAR(100)</span>
              </div>
              <div class="flex justify-between border-b border-dashed border-slate-200 pb-1">
                <span>action</span>
                <span class="text-slate-450">VARCHAR(100)</span>
              </div>
              <div class="flex justify-between">
                <span>timestamp</span>
                <span class="text-slate-450">TIMESTAMP</span>
              </div>
            </div>
          </div>

        </div>
      </div>

      <!-- Tab Content: TABLES INDEX BROWSER -->
      <div id="tab-browse" class="p-6 md:p-8 space-y-6 hidden tab-content-panel">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 class="text-lg font-black text-indigo-950 font-brand flex items-center gap-2">
              <i class="fa-solid fa-folder-tree text-indigo-600"></i> Interactive Live Table Browser
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">Explore active row entities mapped directly to SQL records</p>
          </div>
          <div class="flex items-center gap-2">
            <label class="text-xs font-bold text-slate-500">Choose Table:</label>
            <select id="tableSelector" onchange="loadSelectedTableRows()" class="bg-indigo-50 border border-indigo-200 text-indigo-950 font-bold text-xs rounded-xl px-3 py-2 focus:outline-none cursor-pointer">
              <option value="users">users (${db.users?.length || 0} rows)</option>
              <option value="projects">projects (${db.projects?.length || 0} rows)</option>
              <option value="milestones">milestones (${db.milestones?.length || 0} rows)</option>
              <option value="snagItems">snag_items (${db.snagItems?.length || 0} rows)</option>
              <option value="documents">documents (${db.documents?.length || 0} rows)</option>
              <option value="notifications">notifications (${db.notifications?.length || 0} rows)</option>
              <option value="auditLogs">audit_logs (${db.auditLogs?.length || 0} rows)</option>
            </select>
          </div>
        </div>

        <div class="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
          <i class="fa-solid fa-magnifying-glass text-slate-400 text-sm ml-1"></i>
          <input id="tableSearch" type="text" onkeyup="filterTableRows()" placeholder="Search rows across any column..." class="text-xs bg-transparent border-none outline-none flex-1 text-slate-800 placeholder-slate-400">
        </div>

        <!-- Rendered spreadsheet result wrapper -->
        <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse" id="browseTable">
              <!-- Content injected via JavaScript -->
            </table>
          </div>
          <div class="p-3 bg-slate-50 border-t border-slate-100 text-right text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono-code" id="tableRowCount">
            <!-- Row counters -->
          </div>
        </div>
      </div>

      <!-- Tab Content: MOCK ACTIVE SQL PLAYGROUND -->
      <div id="tab-sqlPlayground" class="p-6 md:p-8 space-y-6 hidden tab-content-panel">
        <h3 class="text-lg font-black text-indigo-950 tracking-tight font-brand flex items-center gap-2">
          <i class="fa-solid fa-bolt text-indigo-600"></i> Interactive SQL playground & Emulator
        </h3>
        <p class="text-xs text-slate-500 leading-relaxed max-w-4xl">
          Execute real-time SELECT queries against your active client data! Choose a standard PostgreSQL query template below, or type your own custom Structured Query in the terminal workspace to inspect operational arrays instantly.
        </p>

        <!-- Template Query select buttons -->
        <div class="bg-indigo-50/50 p-4 border border-indigo-100 rounded-2xl">
          <span class="text-[10px] font-black uppercase text-indigo-700 tracking-wider block mb-2">Preset PostgreSQL Statements:</span>
          <div class="flex flex-wrap gap-2">
            <button onclick="setSQLText('SELECT * FROM users;')" class="p-2 py-1.5 text-left bg-white font-mono-code hover:text-indigo-750 text-[10.5px] font-semibold border border-indigo-200 hover:border-indigo-400 rounded-lg shadow-2xs cursor-pointer">
              Get all registered users
            </button>
            <button onclick="setSQLText('SELECT id, name, total_amount, status FROM projects;')" class="p-2 py-1.5 text-left bg-white font-mono-code hover:text-indigo-750 text-[10.5px] font-semibold border border-indigo-200 hover:border-indigo-400 rounded-lg shadow-2xs cursor-pointer">
              Select project financial headers
            </button>
            <button onclick="setSQLText(\'SELECT * FROM milestones WHERE status = \\\'Paid\\\';\')" class="p-2 py-1.5 text-left bg-white font-mono-code hover:text-indigo-750 text-[10.5px] font-semibold border border-indigo-200 hover:border-indigo-400 rounded-lg shadow-2xs cursor-pointer">
              Get all fully settled milestone logs
            </button>
            <button onclick="setSQLText(\'SELECT * FROM snag_items WHERE room_location = \\\'Kitchen\\\' OR status = \\\'Pending\\\';\')" class="p-2 py-1.5 text-left bg-white font-mono-code hover:text-indigo-750 text-[10.5px] font-semibold border border-indigo-200 hover:border-indigo-400 rounded-lg shadow-2xs cursor-pointer">
              Filter issues with pending snags
            </button>
            <button onclick="setSQLText(\'SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 6;\')" class="p-2 py-1.5 text-left bg-white font-mono-code hover:text-indigo-750 text-[10.5px] font-semibold border border-indigo-200 hover:border-indigo-400 rounded-lg shadow-2xs cursor-pointer">
              Audit trails (newest first)
            </button>
          </div>
        </div>

        <div class="relative">
          <textarea id="sqlTerminalInput" rows="5" class="w-full bg-slate-900 border border-slate-950 font-mono-code text-[#E6E6FA] text-xs p-4 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-lg" placeholder="Type a SQL query here... (e.g. SELECT * FROM milestones WHERE status = 'Paid';)"></textarea>
          <button onclick="executeSQLTerminalQuery()" class="absolute right-4 bottom-4 p-2.5 px-5 bg-amber-500 hover:bg-amber-400 text-indigo-950 text-xs font-black rounded-xl transition-all cursor-pointer font-brand flex items-center gap-2">
            <i class="fa-solid fa-play"></i> Run SQL Query
          </button>
        </div>

        <!-- Terminal evaluation execution console outcome -->
        <div id="playgroundOutputBox" class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white hidden">
          <div class="bg-indigo-950 text-white p-3 font-semibold text-[10px] font-mono-code flex items-center justify-between">
            <span>stdout console response</span>
            <span class="p-1 text-emerald-400 font-bold" id="playgroundSuccessBadge"><i class="fa-solid fa-check-double"></i> QUERY SUCCESS</span>
          </div>
          <div class="overflow-x-auto min-h-[100px]">
            <table class="w-full text-left border-collapse" id="playgroundTable">
              <!-- Result elements -->
            </table>
          </div>
          <div class="p-3 bg-slate-50 border-t border-slate-100 text-right text-[10px] text-slate-400 font-bold font-mono-code" id="playgroundStatusDetail">
            Rows returned: 0
          </div>
        </div>
      </div>

      <!-- Tab Content: RAW DDL SCRIPT -->
      <div id="tab-sqlScript" class="p-6 md:p-8 space-y-6 hidden tab-content-panel">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 class="text-lg font-black text-indigo-950 font-brand">
              <i class="fa-solid fa-scroll text-indigo-600"></i> Auto-Generated Relational SQL Backup Script
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">Full Transaction ledger in valid ANSI & PostgreSQL DDL statements</p>
          </div>
          <button onclick="copyRawSQLScript()" class="p-2 px-3 bg-indigo-50 hover:bg-indigo-150 border border-indigo-200 text-indigo-700 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer">
            <i class="fa-solid fa-copy"></i> Copy Script
          </button>
        </div>

        <div class="bg-slate-900 rounded-2xl overflow-hidden shadow-lg border border-slate-950">
          <div class="bg-slate-850 p-3 flex border-b border-slate-950 items-center justify-between">
            <span class="text-[10px] font-bold text-slate-405 text-slate-400 font-mono-code"><i class="fa-solid fa-database text-amber-500"></i> glory_simon_interiors_backup.sql</span>
            <span class="text-[9px] font-bold bg-[#E6E6FA]/10 text-white px-2 py-0.5 rounded-md">PSQL / ANSI compliant</span>
          </div>
          <pre class="p-4 overflow-x-auto text-[11px] font-mono-code text-[#E6E6FA] max-h-[500px] leading-relaxed select-all" id="rawSqlCodeBlock">${sqlScript.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>
        </div>
      </div>

    </div>

  </main>

  <footer class="mt-20 py-8 border-t border-slate-200 text-center text-xs text-slate-400 bg-white">
    <div class="max-w-7xl mx-auto px-4">
      <p class="font-bold">Glory Simon Interiors • Relational Database Sandbox Console</p>
      <p class="text-[10px] text-slate-450 mt-1">Simulated via relational row translations to real structured tables. Zero mock boundaries.</p>
    </div>
  </footer>

  <!-- Relational active Javascript interpreter execution blocks -->
  <script>
    // Live db arrays injected server-side
    const dbRaw = ${JSON.stringify(db)};

    // Relational field map dictionary helper
    function mapToRelational(row) {
      const newRow = {};
      for (let key in row) {
        let newKey = key;
        if (key === 'clientId') newKey = 'client_id';
        else if (key === 'projectId') newKey = 'project_id';
        else if (key === 'userId') newKey = 'user_id';
        else if (key === 'createdAt') newKey = 'created_at';
        else if (key === 'totalAmount') newKey = 'total_amount';
        else if (key === 'retentionPercentage') newKey = 'retention_percentage';
        else if (key === 'retentionAmount') newKey = 'retention_amount';
        else if (key === 'retentionReleased') newKey = 'retention_released';
        else if (key === 'retentionReleaseDate') newKey = 'retention_release_date';
        else if (key === 'punchListCleared') newKey = 'punch_list_cleared';
        else if (key === 'stageOrder') newKey = 'stage_order';
        else if (key === 'invoiceAmount') newKey = 'invoice_amount';
        else if (key === 'invoiceNumber') newKey = 'invoice_number';
        else if (key === 'paidDate') newKey = 'paid_date';
        else if (key === 'dueDate') newKey = 'due_date';
        else if (key === 'isRetentionApplicable') newKey = 'is_retention_applicable';
        else if (key === 'retentionHeld') newKey = 'retention_held';
        else if (key === 'roomLocation') newKey = 'room_location';
        else if (key === 'reportedBy') newKey = 'reported_by';
        else if (key === 'reportedAt') newKey = 'reported_at';
        else if (key === 'resolvedAt') newKey = 'resolved_at';
        else if (key === 'uploadedBy') newKey = 'uploaded_by';
        else if (key === 'uploadedAt') newKey = 'uploaded_at';
        else if (key === 'operatorId') newKey = 'operator_id';
        else if (key === 'operatorName') newKey = 'operator_name';
        newRow[newKey] = row[key];
      }
      return newRow;
    }

    // Interactive Tab Controller switches
    function switchTab(tabId) {
      document.querySelectorAll('.tab-content-panel').forEach(panel => panel.classList.add('hidden'));
      document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('border-indigo-650', 'text-indigo-650');
        btn.classList.add('border-transparent', 'text-slate-500');
      });

      document.getElementById('tab-' + tabId).classList.remove('hidden');
      const activeBtn = document.getElementById('tab-btn-' + tabId);
      activeBtn.classList.remove('border-transparent', 'text-slate-500');
      activeBtn.classList.add('border-indigo-650', 'text-indigo-650');

      if (tabId === 'browse') {
        loadSelectedTableRows();
      }
    }

    // Browsing system tables
    function loadSelectedTableRows() {
      const selected = document.getElementById('tableSelector').value;
      const rawRows = dbRaw[selected] || [];
      const mappedRows = rawRows.map(mapToRelational);
      renderTableData(mappedRows, 'browseTable', 'tableRowCount');
    }

    function renderTableData(rows, tableId, countId) {
      const table = document.getElementById(tableId);
      table.innerHTML = "";

      if (rows.length === 0) {
        table.innerHTML = "<tr><td class='p-8 text-center text-xs text-slate-400'>No records stored inside this table yet.</td></tr>";
        document.getElementById(countId).innerText = "Table size: 0 rows";
        return;
      }

      // Read columns
      const headers = Object.keys(rows[0]);
      
      // Header thread
      let thead = "<thead class='bg-indigo-900 border-b border-indigo-950 font-mono-code text-xs text-indigo-50 font-semibold uppercase tracking-wider'>";
      thead += "<tr>";
      headers.forEach(h => {
        thead += "<th class='p-3.5'>" + h + "</th>";
      });
      thead+= "</tr></thead>";

      // Row elements
      let tbody = "<tbody class='divide-y divide-slate-100 text-xs font-mono-code text-slate-700'>";
      rows.forEach(r => {
        tbody += "<tr class='hover:bg-indigo-50/20 transition-all row-record-el'>";
        headers.forEach(h => {
          let val = r[h];
          let formattedCell = "";
          
          if (val === null || val === undefined) {
            formattedCell = "<span class='text-slate-300 italic'>NULL</span>";
          } else if (typeof val === 'boolean') {
            formattedCell = val 
              ? "<span class='px-1.5 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded-md font-bold text-[10px]'>TRUE</span>"
              : "<span class='px-1.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-md font-bold text-[10px]'>FALSE</span>";
          } else {
            // String limits
            let cellStr = String(val);
            if (cellStr.startsWith("http") || cellStr.startsWith("data:image")) {
              formattedCell = "<a href='" + cellStr + "' target='_blank' class='text-indigo-600 hover:underline inline-flex items-center gap-1 font-bold'>link <i class='fa-solid fa-arrow-up-right-from-square text-[9px]'></i></a>";
            } else if (cellStr.length > 50) {
              formattedCell = "<span title='" + cellStr + "'>" + cellStr.substring(0, 47) + "...</span>";
            } else {
              formattedCell = cellStr;
            }
          }

          // Special markup for Primary Keys
          const isPK = h === 'id';
          tbody += "<td class='p-3.5 whitespace-nowrap " + (isPK ? 'font-bold text-indigo-900' : '') + "'>" + formattedCell + "</td>";
        });
        tbody += "</tr>";
      });
      tbody += "</tbody>";

      table.innerHTML = thead + tbody;
      document.getElementById(countId).innerText = "Table size: " + rows.length + " rows";
    }

    // Tabular filtering / table search logic
    function filterTableRows() {
      const q = document.getElementById('tableSearch').value.toLowerCase();
      document.querySelectorAll('#browseTable .row-record-el').forEach(tr => {
        const text = tr.innerText.toLowerCase();
        if (text.includes(q)) {
          tr.style.display = "";
        } else {
          tr.style.display = "none";
        }
      });
    }

    // Copying the sql backup code to clipboard safely
    function copyRawSQLScript() {
      const copyText = document.getElementById('rawSqlCodeBlock').innerText;
      navigator.clipboard.writeText(copyText).then(() => {
        alert("Success! Relational SQL database schema and current rows copied to your clipboard.");
      }).catch(err => {
        alert("Clipboard error: " + err.message);
      });
    }

    // Preset SQL workspace updater
    function setSQLText(sql) {
      document.getElementById('sqlTerminalInput').value = sql;
    }

    // Terminal Emulator SELECT Query Engine Custom Parser
    function executeSQLTerminalQuery() {
      const rawQuery = document.getElementById('sqlTerminalInput').value.trim();
      const outputBox = document.getElementById('playgroundOutputBox');
      const playTable = document.getElementById('playgroundTable');
      const successBadge = document.getElementById('playgroundSuccessBadge');
      const statusText = document.getElementById('playgroundStatusDetail');

      outputBox.classList.remove('hidden');
      playTable.innerHTML = "";

      // Ensure select statement
      if (!rawQuery.toUpperCase().startsWith("SELECT")) {
        successBadge.innerHTML = "<i class='fa-solid fa-circle-xmark'></i> COMPILATION EXCEPTION";
        successBadge.className = "p-1 text-rose-450 text-rose-500 font-bold";
        playTable.innerHTML = "<tr><td class='p-6 text-xs font-mono-code text-red-600 leading-relaxed bg-red-50/50 border border-red-100'><p class='font-bold mb-1'><i class='fa-solid fa-triangle-exclamation'></i> PostgreSQL Parser Error:</p>The SQL sandbox and interactive emulator currently only validates and runs standard relational Read-Only Read queries (SELECT statements) to prevent security mutations on user accounts in testing environments.</td></tr>";
        statusText.innerText = "Query aborted: SQL statement must begin with SELECT keyword.";
        return;
      }

      try {
        // Very clever select matches to find which DB table to fetch
        let tName = "";
        const queryUpper = rawQuery.toUpperCase();
        
        if (queryUpper.includes("FROM USERS")) tName = 'users';
        else if (queryUpper.includes("FROM PROJECTS")) tName = 'projects';
        else if (queryUpper.includes("FROM MILESTONES")) tName = 'milestones';
        else if (queryUpper.includes("FROM SNAG_ITEMS") || queryUpper.includes("FROM SNAG")) tName = 'snagItems';
        else if (queryUpper.includes("FROM DOCUMENTS")) tName = 'documents';
        else if (queryUpper.includes("FROM NOTIFICATIONS")) tName = 'notifications';
        else if (queryUpper.includes("FROM AUDIT_LOGS") || queryUpper.includes("FROM AUDIT")) tName = 'auditLogs';
        else {
          throw new Error("Relation table not identified in SELECT statement. Mapped tables are: users, projects, milestones, snag_items, documents, notifications, audit_logs");
        }

        let rawRows = dbRaw[tName] || [];
        let mapped = rawRows.map(mapToRelational);

        // Simple filtering evaluator simulation for WHERE clauses
        if (queryUpper.includes("WHERE")) {
          const whereClause = rawQuery.substring(rawQuery.toUpperCase().indexOf("WHERE") + 5).trim();
          let filterCol = "";
          let filterVal = "";
          let operator = "";

          // Match equal checks
          if (whereClause.includes("=")) {
            const parts = whereClause.split("=");
            filterCol = parts[0].trim().toLowerCase();
            filterVal = parts[1].replace(/['";]/g, "").trim().toLowerCase();
            operator = "=";
          }

          if (filterCol && filterVal) {
            mapped = mapped.filter(r => {
              const rowVal = String(r[filterCol] || '').toLowerCase();
              return rowVal === filterVal;
            });
          }
        }

        // Limit results evaluation representation
        if (queryUpper.includes("LIMIT")) {
          const parts = queryUpper.split("LIMIT");
          const limitNum = parseInt(parts[1].trim().replace(";", ""));
          if (!isNaN(limitNum)) {
            mapped = mapped.slice(0, limitNum);
          }
        }

        // Render tabular matches
        successBadge.innerHTML = "<i class='fa-solid fa-circle-check'></i> EXPORT OK";
        successBadge.className = "p-1 text-emerald-400 font-bold";
        
        renderTableData(mapped, 'playgroundTable', 'playgroundStatusDetail');

      } catch (e) {
        successBadge.innerHTML = "<i class='fa-solid fa-circle-xmark'></i> QUERY ABORTED";
        successBadge.className = "p-1 text-rose-500 font-bold";
        playTable.innerHTML = "<tr><td class='p-6 text-xs font-mono-code text-red-650 leading-relaxed bg-red-50 border border-red-100'><p class='font-bold mb-1'><i class='fa-solid fa-triangle-exclamation'></i> Emulator Syntactic Error:</p>" + e.message + "</td></tr>";
        statusText.innerText = "Execution failed.";
      }
    }

    // Default initialization
    window.onload = function() {
      // Done
    };
  </script>
</body>
</html>`;

    res.status(200).send(html);
  } catch (err: any) {
    res.status(500).send(`<h1>Local SQL Database Viewer Error</h1><p>${err.message}</p>`);
  }
});

// ================= VITE OR STATIC SERVER MIDDLEWARE =================

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running securely on port ${PORT}`);
  });
}

startServer();
