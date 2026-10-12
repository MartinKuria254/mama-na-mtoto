/**
 * Immunization Service.
 *
 * Business logic for immunization record operations.
 */

import type { Database } from "../repositories";
import type { Immunization } from "../../db/schema";
import { NotFoundError, ConstraintError } from "../driver";
import { validateAdministeredDate } from "../../kepi/status";
import type { VaccineChild, AdministeredRecord } from "../../kepi/types";

export class ImmunizationService {
  constructor(private db: Database) {}

  /**
   * Records a vaccine dose with validation.
   *
   * Runs validateAdministeredDate for warnings (returned, not blocking).
   * If the dose is a duplicate, returns a ConstraintError.
   */
  async recordDose(
    childId: string,
    vaccineCode: string,
    doseNumber: number,
    dateAdministered: string,
    batchNumber?: string,
    facilityName?: string,
    notes?: string
  ): Promise<{ immunization: Immunization; warnings: string[] }> {
    // Load child
    const child = await this.db.children.findById(childId);
    if (!child) {
      throw new NotFoundError("Child not found");
    }

    // Validation: date format
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateAdministered)) {
      throw new ConstraintError("Date administered must be in YYYY-MM-DD format");
    }

    // Validation: date not in future
    const today = new Date().toISOString().split("T")[0];
    if (dateAdministered > today) {
      throw new ConstraintError("Date administered cannot be in the future");
    }

    // Validation: date not before birth
    if (dateAdministered < child.date_of_birth) {
      throw new ConstraintError("Date administered cannot be before date of birth");
    }

    // Load existing immunizations for this child
    const existingRecords = await this.db.immunizations.findByChildId(childId);
    const administeredRecords: AdministeredRecord[] = existingRecords.map((r) => ({
      vaccine_code: r.vaccine_code,
      date_administered: r.date_administered,
    }));

    // Check for duplicate dose
    const duplicate = existingRecords.find(
      (r) => r.vaccine_code === vaccineCode && r.dose_number === doseNumber
    );
    if (duplicate) {
      throw new ConstraintError("This dose has already been recorded");
    }

    // Run validation (warnings only, not blocking)
    const vaccineChild: VaccineChild = {
      id: child.id,
      date_of_birth: child.date_of_birth,
      sex: child.sex,
      malaria_vaccine_area: child.malaria_vaccine_area,
      yellow_fever_area: child.yellow_fever_area,
    };

    const warnings = validateAdministeredDate(
      vaccineChild,
      vaccineCode,
      dateAdministered,
      administeredRecords,
      today
    );

    // Create immunization record
    const immunization: Immunization = {
      id: crypto.randomUUID(),
      child_id: childId,
      vaccine_code: vaccineCode,
      dose_number: doseNumber,
      date_administered: dateAdministered,
      batch_number: batchNumber || null,
      facility_name: facilityName || null,
      notes: notes || null,
      created_at: new Date().toISOString(),
    };

    await this.db.immunizations.create(immunization);

    return {
      immunization,
      warnings: warnings.map((w) => w.message),
    };
  }

  /**
   * Deletes an immunization record (undo operation).
   */
  async deleteRecord(childId: string, vaccineCode: string, doseNumber: number): Promise<void> {
    const deleted = await this.db.immunizations.deleteRecord(childId, vaccineCode, doseNumber);
    if (!deleted) {
      throw new NotFoundError("Immunization record not found");
    }
  }
}
