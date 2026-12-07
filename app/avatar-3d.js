'use client';

import { useEffect, useRef } from 'react';
import { mountScene } from './avatar-scene';

export default function Avatar3D({ character, state, speechMotion, onUnsupported }) {
  const host = useRef(null);
  const stateRef = useRef(state);
  const fail = useRef(onUnsupported);
  stateRef.current = state;
  fail.current = onUnsupported;

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    import('three').then(THREE => {
      if (disposed || !host.current) return;
      try {
        cleanup = mountScene(THREE, host.current, character, stateRef, speechMotion, () => fail.current?.());
      } catch {
        fail.current?.();
      }
    }).catch(() => fail.current?.());
    return () => {
      disposed = true;
      cleanup();
    };
  }, [character, speechMotion]);

  return <div ref={host} className="avatar avatar-3d" aria-hidden="true" style={{ '--scene': character.background }} />;
}
