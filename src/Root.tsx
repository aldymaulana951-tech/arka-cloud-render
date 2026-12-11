import React from 'react';
import {Composition} from 'remotion';
import {BridgeShort} from './videos/animated-shorts-test/Bridge';

export const Root: React.FC = () => (
  <>
    <Composition id="AnimatedShortsTest" component={BridgeShort} durationInFrames={300} fps={30} width={1080} height={1920} />
    <Composition id="ArkaStage4" component={BridgeShort} durationInFrames={150} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}}} />
    <Composition id="ArkaStage5" component={BridgeShort} durationInFrames={150} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}, motion: {stage5: true}}} />
    <Composition id="ArkaStage6" component={BridgeShort} durationInFrames={150} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}, motion: {stage5: true}, atmosphere: {stage6: true}}} />
    <Composition id="ArkaStage7" component={BridgeShort} durationInFrames={450} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}, motion: {stage5: true}, atmosphere: {stage6: true}, audio: {stage7: true}}} />
  </>
);
