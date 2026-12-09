/**
 * Database & PostgREST error sanitization helper.
 * Prevents raw SQL table names, constraint names, schema identifiers,
 * and internal stack traces from reaching browser error banners while
 * mapping common PostgreSQL / trigger errors to actionable messages.
 */

export interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

function containsSensitiveSqlDetail(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("violates unique constraint") ||
    lower.includes("violates foreign key constraint") ||
    lower.includes("violates check constraint") ||
    lower.includes("row-level security policy") ||
    lower.includes("permission denied for") ||
    lower.includes("relation \"") ||
    lower.includes("column \"") ||
    lower.includes("schema \"") ||
    lower.includes("pgrst") ||
    lower.includes("postgres") ||
    lower.includes("syntax error at")
  );
}

/**
 * Converts a Supabase/PostgreSQL error or thrown Error into a concise,
 * non-leaky UI-safe message.
 */
export function sanitizeDatabaseError(
  error: DbErrorLike | Error | unknown,
  fallbackMessage: string
): string {
  if (!error) return fallbackMessage;

  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as DbErrorLike).code ?? "")
      : "";
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as DbErrorLike).message ?? "")
        : typeof error === "string"
          ? error
          : "";

  const lower = rawMessage.toLowerCase();

  // Explicit PostgreSQL / PostgREST SQLSTATE mappings
  switch (code) {
    case "23505":
      return "A conflicting record already exists.";
    case "23503":
      return "Referenced record does not exist or belongs to a different workspace.";
    case "23514":
      return "Submitted values violate workspace data validation rules.";
    case "22P02":
      return "Invalid identifier or value format submitted.";
    case "42501":
      return "You do not have permission to perform this action.";
    case "PGRST116":
      return "Requested record could not be uniquely resolved.";
    default:
      break;
  }

  // Known CogniFlow database trigger exceptions (safe operational messages)
  if (lower.includes("historical sent outreach messages are permanent")) {
    return "Sent outreach messages are immutable historical records and cannot be deleted.";
  }
  if (lower.includes("sent outreach messages are immutable")) {
    return "Sent outreach messages cannot be modified. Compose a follow-up instead.";
  }
  if (lower.includes("approved message body is locked")) {
    return "Approved message body is locked and cannot be edited.";
  }
  if (lower.includes("invalid message transition")) {
    return "Message transition violates the draft -> approved -> sent lifecycle.";
  }
  if (lower.includes("sent_copy must be non-null")) {
    return "Sent message copy snapshot is required before marking as sent.";
  }
  if (lower.includes("authentication required")) {
    return "Administrator authentication is required for this operation.";
  }

  return fallbackMessage;
}
