import type { Child } from "../db/schema";
import type { Immunization } from "../db/schema";

export type VaccineChild = Pick<
  Child,
  "id" | "date_of_birth" | "sex" | "malaria_vaccine_area" | "yellow_fever_area"
> & {
  first_name?: string;
};

export type AdministeredRecord = Pick<Immunization, "vaccine_code" | "date_administered">;
