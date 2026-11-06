/**
 * Database Service Layer.
 *
 * Thin service layer that coordinates repository operations with business logic.
 * All services work with the Database interface and are testable.
 *
 * Key principles:
 * - Transactions for multi-step operations
 * - Validation before database writes
 * - Error handling with typed errors
 * - No personal data in error messages
 */

export { ChildService } from "./child";
export { VisitService } from "./visit";
export { ImmunizationService } from "./immunization";
export { DevelopmentMilestoneService } from "./milestones";
export type { ChildBundle } from "./visit";

