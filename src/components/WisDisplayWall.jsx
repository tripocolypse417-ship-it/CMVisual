import React from 'react';
import useWisDisplayState from '../hooks/useWisDisplayState.js';
import { WIS_DISPLAY_LAYOUT, projectDisplayState } from '../lib/wisDisplayLayout.mjs';

export default function WisDisplayWall({store, renderSurface}) {
  const snapshot = useWisDisplayState(store);
  return <section aria-label="WIS incident display wall" className="grid grid-cols-2 lg:grid-cols-4 gap-2">
    <header className="col-span-full font-mono text-xs">Incident {snapshot.incidentId} · {snapshot.mode.toUpperCase()} · Revision {snapshot.revision}</header>
    {WIS_DISPLAY_LAYOUT.map(display => {
      const state = projectDisplayState(snapshot, display.id);
      return <article key={display.id} className={display.id === 'table' ? 'col-span-full rounded-lg border p-3' : 'rounded-lg border p-2'}>
        <h3 className="text-xs uppercase">{display.id} · {display.role}</h3>
        <p className="text-xs">Selected target: {state.selectedTargetId ?? 'None'}</p>
        {renderSurface ? renderSurface(state) : <p className="text-xs">Evidence unavailable</p>}
      </article>;
    })}
  </section>;
}
