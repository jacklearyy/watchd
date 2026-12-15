import "server-only";
import { cookies } from "next/headers";

/** The user's IANA time zone, set by the browser in the `tz` cookie (defaults to Sydney). */
export async function userTimeZone(): Promise<string> {
  const tz = (await cookies()).get("tz")?.value;
  try {
    if (tz) {
      new Intl.DateTimeFormat("en-AU", { timeZone: tz });
      return tz;
    }
  } catch {
    // Invalid zone: fall through.
  }
  return "Australia/Sydney";
}

/** Today's date (yyyy-mm-dd) in the user's time zone, so diary days match their calendar. */
export async function userToday(): Promise<string> {
  return new Intl.DateTimeFormat("en-CA", { timeZone: await userTimeZone() }).format(new Date());
}
