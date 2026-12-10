import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';

export const AnimatedShortsWebGLTest: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: '#111827'}}>
      <ThreeCanvas width={1080} height={1920} camera={{position: [0, 0, 6], fov: 50}}>
        <ambientLight intensity={2} />
        <mesh rotation={[frame / 30, frame / 20, 0]} position={[0, 0, 0]}>
          <boxGeometry args={[2.4, 2.4, 2.4]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
