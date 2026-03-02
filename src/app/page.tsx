export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24 bg-gradient-to-b from-blue-50 to-green-50">
      <div className="text-center space-y-6">
        <h1 className="text-6xl font-bold text-gray-900">🧠 MemorySpark</h1>
        <p className="text-xl text-gray-600 max-w-2xl">
          Family-powered adaptive games from personal memories for mild-moderate dementia.
        </p>
        <div className="mt-8 p-6 bg-white rounded-lg shadow-md">
          <p className="text-gray-700 font-medium">
            ✅ Repository ready for Replit Agent build
          </p>
          <p className="text-sm text-gray-500 mt-2">
            See README.md for full build prompt and documentation
          </p>
        </div>
      </div>
    </main>
  );
}
