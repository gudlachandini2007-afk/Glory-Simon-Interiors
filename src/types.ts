export type UserRole = 'client' | 'manager';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  location?: string;
  password?: string;
  createdAt: string;
}

export type ProjectStatus = 
  | 'Initiated' 
  | 'Design Stage' 
  | 'Procurement & Execution' 
  | 'Snag List Clearance' 
  | 'Defect Liability / Retention' 
  | 'Completed';

export interface Project {
  id: string;
  name: string;
  location: string;
  clientId: string;
  clientName: string;
  managerName: string;
  status: ProjectStatus;
  totalAmount: number;
  retentionPercentage: number; // e.g., 5 for 5%
  retentionAmount: number; // calculated e.g., totalAmount * (retentionPercentage / 100)
  retentionReleased: boolean;
  retentionReleaseDate: string; // Due date for retention claim
  punchListCleared: boolean;
  createdAt: string;
}

export type MilestoneStatus = 'Pending' | 'Invoiced' | 'Paid';

export interface Milestone {
  id: string;
  projectId: string;
  name: string;
  stageOrder: number; // 1 to 6
  weightage: number; // e.g., 10 for 10% representation of total cost
  invoiceAmount: number; // calculated based on weightage
  invoiceNumber: string | null;
  status: MilestoneStatus;
  dueDate: string;
  paidDate: string | null;
  isRetentionApplicable: boolean;
  retentionHeld: number; // e.g., retention percentage held from this stage
  createdAt?: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
}

export interface SnagItem {
  id: string;
  projectId: string;
  description: string;
  roomLocation: string; // e.g., "Master Bedroom", "Kitchen"
  status: 'Pending' | 'In Progress' | 'Cleared';
  reportedBy: string; // Role + Name e.g. "Client: Sarah"
  reportedAt: string;
  resolvedAt: string | null;
}

export interface Document {
  id: string;
  projectId: string;
  name: string;
  type: 'Layout Plan' | 'Quotation' | 'Milestone Invoice' | 'Site Photo' | 'Punch List' | 'Contract';
  fileUrl: string;
  fileName: string;
  fileSize: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  projectId: string;
  projectName: string;
  message: string;
  type: 'info' | 'alert' | 'milestone' | 'retention';
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  projectId: string;
  projectName: string;
  action: string;
  details: string;
  timestamp: string;
}
