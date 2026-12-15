/** Ratings are stored as integers 2–20 (half points), displayed as 1–10. */
export const RATING_DESCRIPTIONS: Record<number, string> = {
  10: "Masterpiece",
  9: "Outstanding",
  8: "Excellent",
  7: "Good",
  6: "Above Average",
  5: "Average",
  4: "Below Average",
  3: "Bad",
  2: "Terrible",
  1: "Awful",
};

export function isValidRating(value: number): boolean {
  return value >= 1 && value <= 10 && Number.isInteger(value * 2);
}

export function ratingToStored(value: number): number {
  if (!isValidRating(value)) throw new RangeError(`Invalid rating: ${value}`);
  return Math.round(value * 2);
}

export function storedToRating(stored: number): number {
  return stored / 2;
}

/** Description for a rating; half points use the whole number below (7.5 → Good). */
export function ratingDescription(value: number): string {
  if (!isValidRating(value)) throw new RangeError(`Invalid rating: ${value}`);
  return RATING_DESCRIPTIONS[Math.floor(value)]!;
}
