import { useSyncExternalStore } from 'react';

// The caller owns the incident-scoped store and authorized transport.
// All panels must receive the same store instance within a React root.
export default function useWisDisplayState(store) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
