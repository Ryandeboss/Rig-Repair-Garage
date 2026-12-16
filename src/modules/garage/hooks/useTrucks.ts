import { useEffect, useState } from 'react';
import type { Truck } from '../domain/types';
import { mockGarageRepository } from '../data/mockGarageRepository';

type TruckState = { status: 'loading' } | { status: 'ready'; trucks: readonly Truck[] } | { status: 'error' };

export function useTrucks() {
  const [state, setState] = useState<TruckState>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    mockGarageRepository.listTrucks().then(
      (trucks) => { if (active) setState({ status: 'ready', trucks }); },
      () => { if (active) setState({ status: 'error' }); },
    );
    return () => { active = false; };
  }, []);
  return state;
}
