import type { TeamMember } from "@workspace/db";

declare global {
  namespace Express {
    interface Request {
      teamMember?: TeamMember;
    }
  }
}

export {};
