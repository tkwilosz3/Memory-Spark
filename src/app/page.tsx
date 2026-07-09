export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8 bg-gradient-to-b from-blue-50 to-green-50">
      <div className="text-center space-y-6 max-w-2xl">
        <h1 className="text-6xl font-bold text-stone-900">🧠 MemorySpark</h1>
        <p className="text-2xl text-stone-700">
          Turns her own life into games she always wins — and shows you it&apos;s working.
        </p>
        <div className="mt-10 flex flex-col sm:flex-row justify-center gap-4">
          <a
            href="/play"
            className="bg-emerald-700 hover:bg-emerald-800 text-white text-2xl font-bold rounded-2xl px-10 py-6 shadow-lg transition-colors"
          >
            ▶ Patient: Play Now
          </a>
          <a
            href="/care"
            className="bg-stone-800 hover:bg-stone-900 text-white text-2xl font-bold rounded-2xl px-10 py-6 shadow-lg transition-colors"
          >
            Family Dashboard
          </a>
        </div>
      </div>
    </main>
  );
}
