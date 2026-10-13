/**
 * Age formatting utility for Mama na Mtoto.
 *
 * Formats a child's age in human-readable plain language (English & Kiswahili).
 */

export interface FormattedAge {
  ageInDays: number;
  ageInMonths: number;
  ageInYears: number;
  displayText: string;
}

/**
 * Calculates and formats age from a birth date (YYYY-MM-DD) to a target date (default: today).
 */
export function formatChildAge(
  dobIso: string,
  locale: "en" | "sw" = "en",
  referenceDateIso?: string
): FormattedAge {
  const [y, m, d] = dobIso.split("-").map(Number);
  const birthDate = new Date(Date.UTC(y, m - 1, d));

  const refDate = referenceDateIso
    ? (() => {
        const [ry, rm, rd] = referenceDateIso.split("-").map(Number);
        return new Date(Date.UTC(ry, rm - 1, rd));
      })()
    : new Date();

  const diffMs = refDate.getTime() - birthDate.getTime();
  const ageInDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));

  const years = Math.floor(ageInDays / 365.25);
  const remainingDays = ageInDays - Math.floor(years * 365.25);
  const months = Math.floor(remainingDays / 30.4375);
  const totalMonths = Math.floor(ageInDays / 30.4375);

  let displayText = "";

  if (locale === "sw") {
    if (ageInDays === 0) {
      displayText = "Amezaliwa leo";
    } else if (ageInDays < 30) {
      const weeks = Math.floor(ageInDays / 7);
      if (weeks === 0) {
        displayText = `Siku ${ageInDays}`;
      } else {
        const daysLeft = ageInDays % 7;
        displayText =
          daysLeft > 0 ? `Wiki ${weeks}, siku ${daysLeft}` : `Wiki ${weeks}`;
      }
    } else if (years < 1) {
      displayText = totalMonths === 1 ? "Mwezi 1" : `Miezi ${totalMonths}`;
    } else if (years < 5) {
      const yrText = years === 1 ? "Mwaka 1" : `Miaka ${years}`;
      if (months > 0) {
        const moText = months === 1 ? "mwezi 1" : `miezi ${months}`;
        displayText = `${yrText}, ${moText}`;
      } else {
        displayText = yrText;
      }
    } else {
      displayText = years === 1 ? "Mwaka 1" : `Miaka ${years}`;
    }
  } else {
    // English
    if (ageInDays === 0) {
      displayText = "Born today";
    } else if (ageInDays < 30) {
      const weeks = Math.floor(ageInDays / 7);
      if (weeks === 0) {
        displayText = ageInDays === 1 ? "1 day old" : `${ageInDays} days old`;
      } else {
        const daysLeft = ageInDays % 7;
        if (daysLeft > 0) {
          displayText = `${weeks} ${weeks === 1 ? "week" : "weeks"}, ${daysLeft} ${daysLeft === 1 ? "day" : "days"} old`;
        } else {
          displayText = weeks === 1 ? "1 week old" : `${weeks} weeks old`;
        }
      }
    } else if (years < 1) {
      displayText =
        totalMonths === 1 ? "1 month old" : `${totalMonths} months old`;
    } else if (years < 5) {
      const yrText = years === 1 ? "1 year" : `${years} years`;
      if (months > 0) {
        const moText = months === 1 ? "1 month" : `${months} months`;
        displayText = `${yrText}, ${moText} old`;
      } else {
        displayText = `${yrText} old`;
      }
    } else {
      displayText = years === 1 ? "1 year old" : `${years} years old`;
    }
  }

  return {
    ageInDays,
    ageInMonths: totalMonths,
    ageInYears: years,
    displayText,
  };
}
