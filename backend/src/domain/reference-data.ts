/** What a new clinic starts with. Used by the setup screen and the setup scripts. */
export const DEPARTMENTS = [
  { code: "wellness", name: "Wellness & Treatment", description: "Yoga, Food, and Ayurvedic Treatment counter operations" },
  { code: "pharmacy", name: "Pharmacy", description: "IP, OP, and Counter Sale pharmacy cash operations" },
] as const;

export const CATEGORIES = [
  { name: "Yoga", department: "wellness", cashIn: true, expense: true, consolidated: false },
  { name: "Food", department: "wellness", cashIn: true, expense: true, consolidated: false },
  { name: "Treatment", department: "wellness", cashIn: true, expense: true, consolidated: false },
  { name: "IP", department: "pharmacy", cashIn: true, expense: false, consolidated: true },
  { name: "OP", department: "pharmacy", cashIn: true, expense: false, consolidated: true },
  { name: "Counter Sale", department: "pharmacy", cashIn: true, expense: false, consolidated: true },
  { name: "Medicines & Stock", department: "pharmacy", cashIn: false, expense: true, consolidated: false },
  { name: "Packaging & Consumables", department: "pharmacy", cashIn: false, expense: true, consolidated: false },
] as const;

/** One running number per kind of record. */
export const SEQUENCE_PREFIXES = ["CT-IN", "CT-EX", "CT-HO", "CT-ADJ", "CT-REV", "CT-RP", "CT-CR", "CT-COR"] as const;
