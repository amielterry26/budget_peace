/**
 * ========================================
 * Budget Peace - Exception Processor
 * ========================================
 * Applies exceptions to generated occurrences.
 *
 * Exception types:
 * - SKIP: Remove a single occurrence entirely
 * - OVERRIDE: Modify fields for a single occurrence
 *
 * Note: "Delete future" is handled by untilDate on the series,
 * not by creating multiple SKIP exceptions.
 */

import type { ExceptionType, ExpensePriority } from '@prisma/client';
import type { GeneratedOccurrence } from './occurrence-generator.js';
import { isSameDay } from './date-utils.js';

// ----------------------------------------
// Types
// ----------------------------------------

/**
 * Exception data from the database
 */
export interface ExceptionData {
  id: string;
  seriesId: string;
  occurrenceDate: Date;
  type: ExceptionType;
  /** Override fields - only used when type = OVERRIDE */
  overrideName: string | null;
  overrideAmountCents: number | null;
  overrideCardId: string | null;
  overridePriority: ExpensePriority | null;
}

/**
 * An occurrence after exception processing
 * Same as GeneratedOccurrence but with exception info attached
 */
export interface ProcessedOccurrence extends GeneratedOccurrence {
  /** True if this occurrence was modified by an OVERRIDE exception */
  wasOverridden: boolean;
  /** The exception ID if one was applied */
  exceptionId: string | null;
}

// ----------------------------------------
// Exception Processing
// ----------------------------------------

/**
 * Apply exceptions to a list of generated occurrences
 *
 * @param occurrences - Generated occurrences before exception processing
 * @param exceptions - Exception records from the database
 * @returns Processed occurrences (with SKIPs removed and OVERRIDEs applied)
 */
export function applyExceptions(
  occurrences: GeneratedOccurrence[],
  exceptions: ExceptionData[]
): ProcessedOccurrence[] {
  // Build a lookup map: seriesId -> Map<dateString, exception>
  // Using date string as key for reliable comparison
  const exceptionMap = buildExceptionMap(exceptions);

  const processedOccurrences: ProcessedOccurrence[] = [];

  for (const occurrence of occurrences) {
    const exception = findException(exceptionMap, occurrence.seriesId, occurrence.occurrenceDate);

    if (!exception) {
      // No exception - include occurrence as-is
      processedOccurrences.push({
        ...occurrence,
        wasOverridden: false,
        exceptionId: null,
      });
      continue;
    }

    if (exception.type === 'SKIP') {
      // SKIP exception - remove this occurrence entirely
      // Don't add to processedOccurrences
      continue;
    }

    if (exception.type === 'OVERRIDE') {
      // OVERRIDE exception - apply override fields
      processedOccurrences.push(applyOverride(occurrence, exception));
      continue;
    }
  }

  return processedOccurrences;
}

// ----------------------------------------
// Helper Functions
// ----------------------------------------

/**
 * Build a nested map for fast exception lookup
 * Structure: seriesId -> dateString -> ExceptionData
 */
function buildExceptionMap(
  exceptions: ExceptionData[]
): Map<string, Map<string, ExceptionData>> {
  const map = new Map<string, Map<string, ExceptionData>>();

  for (const exception of exceptions) {
    let seriesMap = map.get(exception.seriesId);
    if (!seriesMap) {
      seriesMap = new Map();
      map.set(exception.seriesId, seriesMap);
    }

    // Use ISO date string as key for reliable comparison
    const dateKey = exception.occurrenceDate.toISOString().split('T')[0]!;
    seriesMap.set(dateKey, exception);
  }

  return map;
}

/**
 * Find an exception for a specific occurrence
 */
function findException(
  exceptionMap: Map<string, Map<string, ExceptionData>>,
  seriesId: string,
  occurrenceDate: Date
): ExceptionData | undefined {
  const seriesMap = exceptionMap.get(seriesId);
  if (!seriesMap) {
    return undefined;
  }

  const dateKey = occurrenceDate.toISOString().split('T')[0]!;
  return seriesMap.get(dateKey);
}

/**
 * Apply an OVERRIDE exception to an occurrence
 * Only non-null override fields are applied
 */
function applyOverride(
  occurrence: GeneratedOccurrence,
  exception: ExceptionData
): ProcessedOccurrence {
  return {
    seriesId: occurrence.seriesId,
    occurrenceDate: occurrence.occurrenceDate,
    // Apply overrides (use exception value if provided, otherwise keep original)
    name: exception.overrideName ?? occurrence.name,
    amountCents: exception.overrideAmountCents ?? occurrence.amountCents,
    cardId: exception.overrideCardId !== undefined ? exception.overrideCardId : occurrence.cardId,
    priority: exception.overridePriority ?? occurrence.priority,
    // Mark as overridden
    wasOverridden: true,
    exceptionId: exception.id,
  };
}

// ----------------------------------------
// Validation Helpers
// ----------------------------------------

/**
 * Validate that an exception can be created for a given occurrence
 * Returns null if valid, or an error message if invalid
 */
export function validateException(
  seriesId: string,
  occurrenceDate: Date,
  existingExceptions: ExceptionData[]
): string | null {
  // Check if an exception already exists for this occurrence
  for (const exception of existingExceptions) {
    if (
      exception.seriesId === seriesId &&
      isSameDay(exception.occurrenceDate, occurrenceDate)
    ) {
      return `An exception already exists for this occurrence (${exception.type})`;
    }
  }

  return null;
}
