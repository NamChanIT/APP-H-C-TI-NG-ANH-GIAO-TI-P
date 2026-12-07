'use client';

import { useState } from 'react';
import Avatar3D from './avatar-3d';

export default function Avatar({ character, miniature = false, state, speechMotion }) {
  // Fall back to the flat CSS character when the browser has no WebGL.
  const [flat, setFlat] = useState(false);
  if (!miniature && !flat) {
    return <Avatar3D character={character} state={state} speechMotion={speechMotion} onUnsupported={() => setFlat(true)} />;
  }
  return <div aria-hidden="true" className={`avatar ${character.id} ${miniature ? 'miniature' : ''} ${state || ''}`}
    style={{ '--skin': character.skin, '--hair': character.hair, '--shirt': character.shirt, '--scene': character.background }}>
    <div className="avatar-art">
      <div className="portrait-head">
        <i className="hair-back" /><i className="neck" /><i className="ear left" /><i className="ear right" />
        <div className="face">
          <i className="brow left" /><i className="brow right" />
          <i className="eye left" /><i className="eye right" />
          <i className="nose" /><i className="blush left" /><i className="blush right" />
          <i className="mouth" />
        </div>
        <i className="fringe" /><i className="hair-side" />
      </div>
      <i className="torso" /><i className="collar" />
    </div>
  </div>;
}
