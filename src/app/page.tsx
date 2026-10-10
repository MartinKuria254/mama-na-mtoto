import Link from "next/link";

export default function HomePage() {
  const enabled = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center p-8">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Mama na Mtoto</h1>
        <p className="text-xl text-gray-600 mb-8">
          Kenya Mother and Child Health Handbook
        </p>

        {enabled && (
          <Link
            href="/dev/growth"
            className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-blue-700 min-h-[44px]"
          >
            Developer tools
          </Link>
        )}
      </div>
    </div>
  );
}
