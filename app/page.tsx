export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">Clear Trace</h1>
      <p className="mt-4 text-lg leading-8 text-zinc-600">
        See which websites were visited on a shared browser and for how long,
        in a log where every entry is linked to the one before it by a hash, so
        any edit can be detected.
      </p>
      <ul className="mt-8 space-y-3 text-zinc-700">
        <li>
          <span className="font-medium">Tamper-evident log:</span> each visit
          stores a SHA-256 hash of the previous entry plus its own data.
        </li>
        <li>
          <span className="font-medium">Plain-language summary:</span> an AI
          summary of recent browsing.
        </li>
        <li>
          <span className="font-medium">Flag rules:</span> get alerted to
          domains or keywords you care about.
        </li>
      </ul>
      <p className="mt-10 text-sm text-zinc-500">
        Login and dashboard coming soon.
      </p>
    </main>
  );
}
