import "server-only";

/** Raw queries return timestamps as Postgres text. The app uses ISO strings everywhere. */
export const toIso = (value: string | Date): string => new Date(value).toISOString();
export const toIsoOrNull = (value: string | Date | null): string | null => (value === null ? null : toIso(value));
