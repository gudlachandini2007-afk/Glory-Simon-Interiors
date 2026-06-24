import fs from 'fs';
import path from 'path';
import { User, Project, Milestone, SnagItem, Document, Notification, AuditLog } from '../src/types';

// Path for storing persistence file
const DB_FILE = path.resolve(process.cwd(), 'db.json');

interface DatabaseSchema {
  users: User[];
  projects: Project[];
  milestones: Milestone[];
  snagItems: SnagItem[];
  documents: Document[];
  notifications: Notification[];
  auditLogs: AuditLog[];
}

// Initial robust seed data to make the app beautiful and instantly testable
const DEFAULT_DB: DatabaseSchema = {
  users: [
    {
      id: "usr_mgr_1",
      email: "manager@gmail.com",
      name: "Glory Simon",
      role: "manager",
      phone: "+1 (555) 123-4567",
      location: "Design Studio, HQ",
      createdAt: new Date("2026-01-10").toISOString()
    },
    {
      id: "usr_clt_1",
      email: "client@gmail.com",
      name: "Sarah Connor",
      role: "client",
      phone: "+1 (555) 987-6543",
      location: "Villa 42, Ocean Crest Blvd",
      createdAt: new Date("2026-02-01").toISOString()
    },
    {
      id: "usr_clt_2",
      email: "client2@gmail.com",
      name: "Robert Chen",
      role: "client",
      phone: "+1 (555) 345-6789",
      location: "Penthouse B, Skyline Heights",
      createdAt: new Date("2026-03-05").toISOString()
    }
  ],
  projects: [
    {
      id: "proj_sarah_1",
      name: "Villa Horizon Living Area",
      location: "Ocean Crest Villa 42",
      clientId: "usr_clt_1",
      clientName: "Sarah Connor",
      managerName: "Glory Simon",
      status: "Defect Liability / Retention",
      totalAmount: 120000,
      retentionPercentage: 5,
      retentionAmount: 6000,
      retentionReleased: false,
      retentionReleaseDate: new Date("2026-06-25").toISOString(), // retention claims soon!
      punchListCleared: false,
      createdAt: new Date("2026-02-15").toISOString()
    },
    {
      id: "proj_robert_2",
      name: "Skyline Penthouse Modular Kitchen",
      location: "Heights Apartment 1204",
      clientId: "usr_clt_2",
      clientName: "Robert Chen",
      managerName: "Glory Simon",
      status: "Procurement & Execution",
      totalAmount: 85000,
      retentionPercentage: 10,
      retentionAmount: 8500,
      retentionReleased: false,
      retentionReleaseDate: new Date("2026-09-15").toISOString(),
      punchListCleared: false,
      createdAt: new Date("2026-03-10").toISOString()
    }
  ],
  milestones: [
    // Sarah's project milestones
    {
      id: "ms_sarah_1",
      projectId: "proj_sarah_1",
      name: "Inception, Theme & Space Planning",
      stageOrder: 1,
      weightage: 15,
      invoiceAmount: 18000,
      invoiceNumber: "INV-2026-001",
      status: "Paid",
      dueDate: "2026-02-25T00:00:00.000Z",
      paidDate: "2026-02-24T14:30:00.000Z",
      isRetentionApplicable: true,
      retentionHeld: 900 // 5% of invoice amount
    },
    {
      id: "ms_sarah_2",
      projectId: "proj_sarah_1",
      name: "Plumbing, Civil Alterations & Demolition",
      stageOrder: 2,
      weightage: 15,
      invoiceAmount: 18000,
      invoiceNumber: "INV-2026-004",
      status: "Paid",
      dueDate: "2026-03-15T00:00:00.000Z",
      paidDate: "2026-03-16T10:15:00.000Z",
      isRetentionApplicable: true,
      retentionHeld: 900
    },
    {
      id: "ms_sarah_3",
      projectId: "proj_sarah_1",
      name: "False Ceiling & Electrical Concealment",
      stageOrder: 3,
      weightage: 20,
      invoiceAmount: 24000,
      invoiceNumber: "INV-2026-009",
      status: "Paid",
      dueDate: "2026-04-10T00:00:00.000Z",
      paidDate: "2026-04-09T16:45:00.000Z",
      isRetentionApplicable: true,
      retentionHeld: 1200
    },
    {
      id: "ms_sarah_4",
      projectId: "proj_sarah_1",
      name: "Premium Woodwork, Cabinetry & Veneers",
      stageOrder: 4,
      weightage: 30,
      invoiceAmount: 36000,
      invoiceNumber: "INV-2026-015",
      status: "Paid",
      dueDate: "2026-05-05T00:00:00.000Z",
      paidDate: "2026-05-08T11:00:00.000Z",
      isRetentionApplicable: true,
      retentionHeld: 1800
    },
    {
      id: "ms_sarah_5",
      projectId: "proj_sarah_1",
      name: "Finishing, Wall Treatment & Lighting Trim",
      stageOrder: 5,
      weightage: 10,
      invoiceAmount: 12000,
      invoiceNumber: "INV-2026-021",
      status: "Invoiced",
      dueDate: "2026-06-10T00:00:00.000Z",
      paidDate: null,
      isRetentionApplicable: true,
      retentionHeld: 600
    },
    {
      id: "ms_sarah_6",
      projectId: "proj_sarah_1",
      name: "Handover Inspection, Punch List & Defect liability",
      stageOrder: 6,
      weightage: 10,
      invoiceAmount: 12000,
      invoiceNumber: null,
      status: "Pending",
      dueDate: "2026-06-25T00:00:00.000Z",
      paidDate: null,
      isRetentionApplicable: true,
      retentionHeld: 600
    },

    // Robert's project milestones
    {
      id: "ms_robert_1",
      projectId: "proj_robert_2",
      name: "Inception, Theme & Space Planning",
      stageOrder: 1,
      weightage: 20,
      invoiceAmount: 17000,
      invoiceNumber: "INV-2026-003",
      status: "Paid",
      dueDate: "2026-03-25T00:00:00.000Z",
      paidDate: "2026-03-22T09:30:00.000Z",
      isRetentionApplicable: true,
      retentionHeld: 1700 // 10%
    },
    {
      id: "ms_robert_2",
      projectId: "proj_robert_2",
      name: "Plumbing, Civil Alterations & Demolition",
      stageOrder: 2,
      weightage: 10,
      invoiceAmount: 8500,
      invoiceNumber: "INV-2026-007",
      status: "Paid",
      dueDate: "2026-04-15T00:00:00.000Z",
      paidDate: "2026-04-18T15:20:00.000Z",
      isRetentionApplicable: true,
      retentionHeld: 850
    },
    {
      id: "ms_robert_3",
      projectId: "proj_robert_2",
      name: "False Ceiling & Electrical Concealment",
      stageOrder: 3,
      weightage: 20,
      invoiceAmount: 17000,
      invoiceNumber: "INV-2026-018",
      status: "Invoiced",
      dueDate: "2026-05-20T00:00:00.000Z",
      paidDate: null,
      isRetentionApplicable: true,
      retentionHeld: 1700
    },
    {
      id: "ms_robert_4",
      projectId: "proj_robert_2",
      name: "Premium Woodwork, Cabinetry & Veneers",
      stageOrder: 4,
      weightage: 30,
      invoiceAmount: 25500,
      invoiceNumber: null,
      status: "Pending",
      dueDate: "2026-06-30T00:00:00.000Z",
      paidDate: null,
      isRetentionApplicable: true,
      retentionHeld: 2550
    },
    {
      id: "ms_robert_5",
      projectId: "proj_robert_2",
      name: "Finishing, Wall Treatment & Lighting Trim",
      stageOrder: 5,
      weightage: 10,
      invoiceAmount: 8500,
      invoiceNumber: null,
      status: "Pending",
      dueDate: "2026-07-20T00:00:00.000Z",
      paidDate: null,
      isRetentionApplicable: true,
      retentionHeld: 850
    },
    {
      id: "ms_robert_6",
      projectId: "proj_robert_2",
      name: "Handover Inspection, Punch List & Defect liability",
      stageOrder: 6,
      weightage: 10,
      invoiceAmount: 8500,
      invoiceNumber: null,
      status: "Pending",
      dueDate: "2026-09-15T00:00:00.000Z",
      paidDate: null,
      isRetentionApplicable: true,
      retentionHeld: 850
    }
  ],
  snagItems: [
    {
      id: "snag_1",
      projectId: "proj_sarah_1",
      description: "Minor hairline paint crack on southern partition wall",
      roomLocation: "Main Living Room",
      status: "In Progress",
      reportedBy: "Client: Sarah",
      reportedAt: "2026-06-05T10:00:00.000Z",
      resolvedAt: null
    },
    {
      id: "snag_2",
      projectId: "proj_sarah_1",
      description: "Touch up soft dampener for corner pantry drawer track",
      roomLocation: "Pantry Archway",
      status: "Pending",
      reportedBy: "Client: Sarah",
      reportedAt: "2026-06-11T16:30:00.000Z",
      resolvedAt: null
    },
    {
      id: "snag_3",
      projectId: "proj_sarah_1",
      description: "Clean dust residue around the overhead chandelier canopy",
      roomLocation: "Double Height Foyer",
      status: "Cleared",
      reportedBy: "Manager: Glory",
      reportedAt: "2026-06-01T09:00:00.000Z",
      resolvedAt: "2026-06-03T14:00:00.000Z"
    }
  ],
  documents: [
    {
      id: "doc_1",
      projectId: "proj_sarah_1",
      name: "Approved Concept Pitch & Material Moodboard",
      type: "Layout Plan",
      fileUrl: "/assets/sample_moodboard.pdf",
      fileName: "Villa_Horizon_Moodboard.pdf",
      fileSize: "4.2 MB",
      uploadedBy: "Manager: Glory Simon",
      uploadedAt: "2026-02-18T11:20:00.000Z"
    },
    {
      id: "doc_2",
      projectId: "proj_sarah_1",
      name: "Executed Work Completion Agreement",
      type: "Contract",
      fileUrl: "/assets/sarah_completion_signed.pdf",
      fileName: "Sarah_Completion_Signed.pdf",
      fileSize: "1.8 MB",
      uploadedBy: "Manager: Glory Simon",
      uploadedAt: "2026-05-15T09:00:00.000Z"
    }
  ],
  notifications: [
    {
      id: "notif_1",
      userId: "usr_clt_1",
      projectId: "proj_sarah_1",
      projectName: "Villa Horizon Living Area",
      message: "Stage 5 Milestone was invoiced (INV-2026-021). Outstanding payment: ₹12,000.",
      type: "milestone",
      read: false,
      createdAt: "2026-06-10T14:45:00.000Z"
    },
    {
      id: "notif_2",
      userId: "usr_mgr_1",
      projectId: "proj_sarah_1",
      projectName: "Villa Horizon Living Area",
      message: "Sarah Connor has reported a new snag item in the Main Living Room.",
      type: "info",
      read: false,
      createdAt: "2026-06-11T16:35:00.000Z"
    }
  ],
  auditLogs: [
    {
      id: "audit_1",
      userId: "usr_mgr_1",
      userName: "Glory Simon",
      userRole: "manager",
      projectId: "proj_sarah_1",
      projectName: "Villa Horizon Living Area",
      action: "Project Stage Transitioned",
      details: "Transitioned project stage from 'Cabinetry Woodwork' to 'Defect Liability / Retention'.",
      timestamp: "2026-05-15T09:05:00.000Z"
    },
    {
      id: "audit_2",
      userId: "usr_mgr_1",
      userName: "Glory Simon",
      userRole: "manager",
      projectId: "proj_sarah_1",
      projectName: "Villa Horizon Living Area",
      action: "Invoice Raised",
      details: "Issued Invoice INV-2026-021 for Milestone 5 'Finishing & Paintings (₹12,000)' with 5% retention held.",
      timestamp: "2026-06-10T14:40:00.000Z"
    }
  ]
};

// Helper inside server to load DB
export function readDB(): DatabaseSchema {
  try {
    if (!fs.existsSync(DB_FILE)) {
      writeDB(DEFAULT_DB);
      return DEFAULT_DB;
    }
    const data = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(data) as DatabaseSchema;
  } catch (error) {
    console.error("Failed to read DB file, defaulting to seed:", error);
    return DEFAULT_DB;
  }
}

// Helper to write DB
export function writeDB(db: DatabaseSchema) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (error) {
    console.error("Failed to write DB file:", error);
  }
}

// Add logs with clear system metadata
export function logAction(
  userId: string,
  userName: string,
  userRole: 'client' | 'manager',
  projectId: string,
  projectName: string,
  action: string,
  details: string
) {
  const db = readDB();
  const log: AuditLog = {
    id: `audit_${Date.now()}`,
    userId,
    userName,
    userRole,
    projectId,
    projectName,
    action,
    details,
    timestamp: new Date().toISOString()
  };
  db.auditLogs.unshift(log);
  writeDB(db);
  return log;
}

// System notifications push
export function pushNotification(
  userId: string,
  projectId: string,
  projectName: string,
  message: string,
  type: 'info' | 'alert' | 'milestone' | 'retention'
) {
  const db = readDB();
  const notif: Notification = {
    id: `notif_${Date.now()}`,
    userId,
    projectId,
    projectName,
    message,
    type,
    read: false,
    createdAt: new Date().toISOString()
  };
  db.notifications.unshift(notif);
  writeDB(db);
  return notif;
}
