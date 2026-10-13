/**
 * Onboarding Layout.
 *
 * Intentionally minimal — does NOT include DatabaseProvider.
 * The onboarding flow must complete before the database initialises
 * so that the locale preference is available at DB-init time.
 *
 * The root layout still applies (fonts, global CSS, viewport meta).
 */
export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

