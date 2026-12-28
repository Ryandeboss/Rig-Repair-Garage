import { mockGarageRepository } from '../data/mockGarageRepository';

// Stable shared boundary for forms. Replace adapter here when the API is ready.
// Call the relevant screen's reload function after a successful write.
export function useGarageActions() {
  return mockGarageRepository;
}
