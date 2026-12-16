import { useTrucks } from '../hooks/useTrucks';

export function GarageHome() {
  const state = useTrucks();
  const sample = state.status === 'ready' ? state.trucks[0] : undefined;
  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <p className="text-sm font-semibold uppercase tracking-widest text-slate-600">My Rig</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Your garage</h1>
      <p className="mt-3 max-w-xl text-slate-600">One place for your trucks, mileage and maintenance records.</p>
      <aside className="mt-7 rounded-lg border border-slate-300 bg-slate-100 p-4 text-sm text-slate-700">Development preview · Fictional data only. No accounts or saved changes yet.</aside>
      <section aria-labelledby="sample-heading" className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 id="sample-heading" className="text-sm font-medium text-slate-600">Example truck</h2>
        {state.status === 'loading' && <p role="status" className="mt-3">Loading example…</p>}
        {state.status === 'error' && <p role="alert" className="mt-3">Could not load example truck.</p>}
        {state.status === 'ready' && !sample && <p className="mt-3">No example trucks available.</p>}
        {sample && <>
          <h3 className="mt-2 text-2xl font-semibold">{sample.name}</h3>
          <p className="mt-1 text-slate-600">{sample.year} {sample.make} {sample.model}</p>
          <dl className="mt-6 grid gap-5 border-t border-slate-200 pt-5 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-600">Engine</dt><dd className="mt-1 font-medium">{sample.engine ?? 'Not provided'}</dd></div>
            <div><dt className="text-sm text-slate-600">Mileage</dt><dd className="mt-1 font-medium">{sample.mileage === null ? 'Mileage not recorded' : `${sample.mileage.toLocaleString('en-US')} mi`}</dd></div>
          </dl>
        </>}
      </section>
      <section className="mt-8"><h2 className="text-xl font-semibold">Coming next</h2><p className="mt-2 text-slate-600">Truck selection, truck profiles, mileage updates and maintenance history will be built in upcoming features.</p></section>
    </main>
  );
}
