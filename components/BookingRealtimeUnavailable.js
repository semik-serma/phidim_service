import Link from "next/link";
import { BOOKING_REALTIME_NOTICE } from "@/lib/backendConfig";

export default function BookingRealtimeUnavailable({ title, dashboard }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
      <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h1>
        <p role="status" className="my-4 text-sm text-slate-600 dark:text-slate-300">{BOOKING_REALTIME_NOTICE}</p>
        <Link href={dashboard} className="text-sm font-semibold text-slate-700 dark:text-slate-200">Back to dashboard</Link>
      </div>
    </main>
  );
}
