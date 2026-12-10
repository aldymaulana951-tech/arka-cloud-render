import React from 'react';
import {AbsoluteFill, getInputProps, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useFrame, useThree} from '@react-three/fiber';
import {EffectComposer as R3FEffectComposer} from '@react-three/postprocessing';
import {EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode} from 'postprocessing';
import {UnsignedByteType} from 'three';

const ImperativeComposer: React.FC = () => {
  const {gl, scene, camera, size, viewport} = useThree();
  const composer = React.useMemo(() => {
    const c = new EffectComposer(gl, {multisampling: 0});
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new EffectPass(camera, new ToneMappingEffect({mode: ToneMappingMode.NEUTRAL})));
    return c;
  }, [gl, scene, camera]);
  React.useEffect(() => () => composer.dispose(), [composer]);
  useFrame((_, delta) => {
    composer.setSize(size.width, size.height);
    composer.render(delta);
  }, 1);
  return null;
};

export const AnimatedShortsWebGLComposerTest: React.FC = () => {
  const frame = useCurrentFrame();
  const mode = (getInputProps() as {mode?: string}).mode ?? 'wrapper';
  const tone = React.useMemo(() => new ToneMappingEffect({mode: ToneMappingMode.NEUTRAL}), []);
  return (
    <AbsoluteFill style={{backgroundColor: '#111827'}}>
      <ThreeCanvas width={1080} height={1920} camera={{position: [0, 0, 6], fov: 50}}>
        <ambientLight intensity={2} />
        <mesh rotation={[frame / 30, frame / 20, 0]}>
          <boxGeometry args={[2.4, 2.4, 2.4]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
        {mode === 'imperative' ? <ImperativeComposer /> : (
          <R3FEffectComposer multisampling={0} {...(mode === 'ubyte' ? {frameBufferType: UnsignedByteType} : {})}>
            <primitive object={tone} dispose={null} />
          </R3FEffectComposer>
        )}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
