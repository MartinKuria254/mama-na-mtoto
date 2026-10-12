import Image from "next/image";
import Link from "next/link";

const DEV_TOOLS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

export default function Home() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        <Image
          className="dark:invert h-5 w-[100px]"
          src="/next.svg"
          alt="Next.js logo"
          width={100}
          height={20}
          priority
        />
        <div className="flex flex-col items-center gap-6 text-center sm:items-start sm:text-left">
          <h1 className="max-w-xs text-3xl font-semibold leading-10 tracking-tight text-black dark:text-zinc-50">
            Mama na Mtoto
          </h1>
          <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            Kenya Mother and Child Health Handbook (MOH 216) digitization
          </p>
        </div>
        <div className="flex flex-col gap-4 text-base font-medium sm:flex-row">
          {DEV_TOOLS_ENABLED && (
            <>
              <Link
                href="/dev/growth"
                className="flex h-12 w-full items-center justify-center rounded-full bg-blue-600 text-white px-5 transition-colors hover:bg-blue-700 md:w-[180px]"
              >
                Growth Tools
              </Link>
              <Link
                href="/dev/vaccines"
                className="flex h-12 w-full items-center justify-center rounded-full bg-green-600 text-white px-5 transition-colors hover:bg-green-700 md:w-[180px]"
              >
                Vaccine Tools
              </Link>
              <Link
                href="/dev/database"
                className="flex h-12 w-full items-center justify-center rounded-full bg-purple-600 text-white px-5 transition-colors hover:bg-purple-700 md:w-[180px]"
              >
                Database Tools
              </Link>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
