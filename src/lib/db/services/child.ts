/**
 * Child Service.
 *
 * Business logic for child record operations.
 */

import type { Database } from "../repositories";
import type { CreateChildInput } from "../repositories/children";
import { NotFoundError, ConstraintError } from "../driver";

export class ChildService {
  constructor(private db: Database) {}

  /**
   * Creates a new child record.
   */
  async createChild(input: CreateChildInput): Promise<import("../../db/schema").Child> {
    // Validation: required fields
    if (!input.first_name || !input.last_name) {
      throw new ConstraintError("First name and last name are required");
    }
    if (!input.date_of_birth) {
      throw new ConstraintError("Date of birth is required");
    }
    if (!input.sex || (input.sex !== "male" && input.sex !== "female")) {
      throw new ConstraintError("Valid sex (male or female) is required");
    }

    // Validation: date format
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date_of_birth)) {
      throw new ConstraintError("Date of birth must be in YYYY-MM-DD format");
    }

    // Validation: reasonable dates
    const dob = new Date(input.date_of_birth);
    const now = new Date();
    if (dob > now) {
      throw new ConstraintError("Date of birth cannot be in the future");
    }
    if (dob < new Date("1900-01-01")) {
      throw new ConstraintError("Date of birth is too far in the past");
    }

    // Validation: reasonable measurements
    if (input.birth_weight_kg && (input.birth_weight_kg < 0.5 || input.birth_weight_kg > 10)) {
      throw new ConstraintError("Birth weight must be between 0.5 and 10 kg");
    }
    if (input.gestational_age_weeks && (input.gestational_age_weeks < 20 || input.gestational_age_weeks > 45)) {
      throw new ConstraintError("Gestational age must be between 20 and 45 weeks");
    }

    // Validation: area flags
    if (input.malaria_vaccine_area && !["yes", "no", "unknown"].includes(input.malaria_vaccine_area)) {
      throw new ConstraintError("Malaria vaccine area must be yes, no, or unknown");
    }
    if (input.yellow_fever_area && !["yes", "no", "unknown"].includes(input.yellow_fever_area)) {
      throw new ConstraintError("Yellow fever area must be yes, no, or unknown");
    }

    return this.db.children.create(input);
  }

  /**
   * Deletes a child record.
   * Cascade deletes will handle visits, immunizations, and reminders.
   */
  async deleteChild(id: string): Promise<void> {
    const child = await this.db.children.findById(id);
    if (!child) {
      throw new NotFoundError("Child not found");
    }

    const deleted = await this.db.children.delete(id);
    if (!deleted) {
      throw new NotFoundError("Failed to delete child");
    }
  }
}
