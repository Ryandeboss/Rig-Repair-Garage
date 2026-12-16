import { GarageHome } from '../modules/garage/pages/GarageHome';

export function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  return (
    <>
      <header className="border-b border-slate-700 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <a href="/" className="text-lg font-semibold tracking-tight">Rig Repair <span className="text-slate-300">Garage</span></a>
          <nav aria-label="Main navigation"><a href="/garage" className="rounded-md bg-slate-800 px-4 py-2 text-sm font-medium">My Rig</a></nav>
        </div>
      </header>
      {path === '/' || path === '/garage' ? <GarageHome /> : (
        <main className="mx-auto max-w-5xl px-5 py-12"><h1 className="text-2xl font-semibold">Page not found</h1><a href="/garage" className="mt-4 inline-block text-sky-800 underline">Back to garage</a></main>
      )}
      <footer className="mx-auto max-w-5xl px-5 py-6 text-sm text-slate-600">Rig Repair Connect · Development prototype</footer>
    </>
  );
}
