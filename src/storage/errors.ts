export type ProblemKind = "auth" | "network" | "rate" | "missing-repo" | "no-write" | "public-repo" | "upload" | "other";

export class AppError extends Error {
  readonly kind: ProblemKind;
  readonly year?: number;
  constructor(kind: ProblemKind, message: string, year?: number) {
    super(message);
    this.name = "AppError";
    this.kind = kind;
    this.year = year;
  }
}

export const toAppError = (e: unknown): AppError =>
  e instanceof AppError ? e : new AppError("other", e instanceof Error ? e.message : String(e));
