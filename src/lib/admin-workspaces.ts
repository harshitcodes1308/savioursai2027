// Saviours runs two admin workspaces: ICSE (saviours.pro) and CBSE (cbse.saviours.pro).
// Each is its own app with its own database; the sidebar switcher hands an admin
// from one to the other. This file is identical in both repos except CURRENT_WORKSPACE.
export type WorkspaceId = "icse" | "cbse";

export const CURRENT_WORKSPACE: WorkspaceId = "icse";

export type Workspace = { id: WorkspaceId; name: string; short: string; tagline: string; origin: string; accent: string };

export const WORKSPACES: Record<WorkspaceId, Workspace> = {
  icse: {
    id: "icse",
    name: "Saviours ICSE",
    short: "ICSE",
    tagline: "ICSE Class 10 workspace",
    origin: (process.env.NEXT_PUBLIC_ICSE_ADMIN_ORIGIN ?? "https://saviours.pro").replace(/\/$/, ""),
    accent: "#00d4ff",
  },
  cbse: {
    id: "cbse",
    name: "Saviours CBSE",
    short: "CBSE",
    tagline: "CBSE Class 10 workspace",
    origin: (process.env.NEXT_PUBLIC_CBSE_ADMIN_ORIGIN ?? "https://cbse.saviours.pro").replace(/\/$/, ""),
    accent: "#2D81F7",
  },
};

export const isWorkspaceId = (value: unknown): value is WorkspaceId => value === "icse" || value === "cbse";
export const otherWorkspace = (id: WorkspaceId = CURRENT_WORKSPACE): Workspace => WORKSPACES[id === "icse" ? "cbse" : "icse"];
