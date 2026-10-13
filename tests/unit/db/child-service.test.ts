import { describe, it, expect, beforeEach } from "vitest";
import { createInMemoryDatabase } from "@/lib/db/repositories";
import { ChildService } from "@/lib/db/services/child";
import { ConstraintError, NotFoundError } from "@/lib/db/driver";
import type { Database } from "@/lib/db/repositories";

describe("ChildService", () => {
  let db: Database;
  let service: ChildService;

  beforeEach(() => {
    db = createInMemoryDatabase();
    service = new ChildService(db);
  });

  it("creates a child with required fields and defaults for optional fields", async () => {
    // SYNTHETIC test fixture
    const child = await service.createChild({
      id: "syn-test-child-1",
      first_name: "Amani",
      last_name: "Mwangi",
      sex: "female",
      date_of_birth: "2026-01-15",
    });

    expect(child.first_name).toBe("Amani");
    expect(child.last_name).toBe("Mwangi");
    expect(child.sex).toBe("female");
    expect(child.gestational_age_weeks).toBe(40);
    expect(child.birth_weight_kg).toBe(0);
    expect(child.malaria_vaccine_area).toBe("unknown");
    expect(child.yellow_fever_area).toBe("unknown");
  });

  it("creates a child with custom birth weight and malaria area", async () => {
    const child = await service.createChild({
      id: "syn-test-child-2",
      first_name: "Baraka",
      last_name: "Otieno",
      sex: "male",
      date_of_birth: "2026-02-10",
      birth_weight_kg: 3.4,
      gestational_age_weeks: 39,
      malaria_vaccine_area: "yes",
      yellow_fever_area: "no",
    });

    expect(child.birth_weight_kg).toBe(3.4);
    expect(child.gestational_age_weeks).toBe(39);
    expect(child.malaria_vaccine_area).toBe("yes");
    expect(child.yellow_fever_area).toBe("no");
  });

  it("rejects future date of birth", async () => {
    await expect(
      service.createChild({
        id: "syn-future",
        first_name: "Future",
        last_name: "Baby",
        sex: "female",
        date_of_birth: "2099-01-01",
      })
    ).rejects.toThrow(ConstraintError);
  });

  it("updates an existing child", async () => {
    const child = await service.createChild({
      id: "syn-update-child",
      first_name: "Zawadi",
      last_name: "Kariuki",
      sex: "female",
      date_of_birth: "2026-03-01",
    });

    const updated = await service.updateChild(child.id, {
      first_name: "Zawadi Joy",
      malaria_vaccine_area: "yes",
      yellow_fever_area: "yes",
      birth_weight_kg: 3.1,
    });

    expect(updated.first_name).toBe("Zawadi Joy");
    expect(updated.malaria_vaccine_area).toBe("yes");
    expect(updated.yellow_fever_area).toBe("yes");
    expect(updated.birth_weight_kg).toBe(3.1);
  });

  it("throws NotFoundError when updating non-existent child", async () => {
    await expect(
      service.updateChild("non-existent-id", { first_name: "Test" })
    ).rejects.toThrow(NotFoundError);
  });

  it("deletes a child record", async () => {
    const child = await service.createChild({
      id: "syn-delete-child",
      first_name: "Nia",
      last_name: "Wanjiru",
      sex: "female",
      date_of_birth: "2026-04-01",
    });

    await service.deleteChild(child.id);
    const found = await db.children.findById(child.id);
    expect(found).toBeNull();
  });
});
