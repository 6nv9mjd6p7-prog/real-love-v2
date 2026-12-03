/**
 * Stage 1 client-only checks. Backend eligibility and location resolution
 * remain authoritative and are deliberately not implemented here.
 */
export type BasicsValues = {
  displayName: string;
  dateOfBirth: string;
  locality: string;
  region: string;
  country: string;
};

export type BasicsErrors = Partial<Record<keyof BasicsValues, string>>;

export const EMPTY_BASICS: BasicsValues = {
  displayName: "",
  dateOfBirth: "",
  locality: "",
  region: "",
  country: "",
};

export function todayLocalISO(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function validDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export function calculateAge(dateOfBirth: string, today: string): number | null {
  if (!validDateOnly(dateOfBirth) || !validDateOnly(today) || dateOfBirth > today) return null;
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split("-").map(Number);
  const [year, month, day] = today.split("-").map(Number);
  return year - birthYear - (month < birthMonth || (month === birthMonth && day < birthDay) ? 1 : 0);
}

export function adultCutoffISO(today: string): string {
  const [year, month, day] = today.split("-").map(Number);
  const cutoff = new Date(0);
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCFullYear(year - 18, month - 1, day);
  return String(cutoff.getUTCFullYear()).padStart(4, "0") + "-" +
    String(cutoff.getUTCMonth() + 1).padStart(2, "0") + "-" +
    String(cutoff.getUTCDate()).padStart(2, "0");
}

export function validateBasics(values: BasicsValues, today = todayLocalISO()): BasicsErrors {
  const errors: BasicsErrors = {};
  const displayName = values.displayName.trim();
  if (!displayName) errors.displayName = "Enter a display name.";
  else if (displayName.length > 80) errors.displayName = "Use 80 characters or fewer.";

  if (!values.dateOfBirth) {
    errors.dateOfBirth = "Enter your date of birth.";
  } else {
    const age = calculateAge(values.dateOfBirth, today);
    if (age === null) errors.dateOfBirth = "Enter a valid date of birth that is not in the future.";
    else if (age < 18) errors.dateOfBirth = "You must be at least 18 to join Real Love.";
  }

  if (!values.locality.trim()) errors.locality = "Enter a city or general area.";
  if (!values.country.trim()) errors.country = "Enter your country.";
  return errors;
}

export function normalizeBasics(values: BasicsValues): BasicsValues {
  const clean = (value: string) => value.trim().replace(/\s+/g, " ");
  return {
    displayName: clean(values.displayName),
    dateOfBirth: values.dateOfBirth,
    locality: clean(values.locality),
    region: clean(values.region),
    country: clean(values.country),
  };
}
