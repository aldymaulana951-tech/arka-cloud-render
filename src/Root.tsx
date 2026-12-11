import React from 'react';
import {Composition} from 'remotion';
import {BridgeShort} from './videos/animated-shorts-test/Bridge';
import {ArkaStage7} from './videos/animated-shorts-test/stage7';
import {ArkaStage8} from './videos/animated-shorts-test/stage8';
import {ArkaEpisode1Backgrounds, BG_FRAMES, EP1_FRAMES} from './videos/animated-shorts-test/backgrounds';
import {ArkaEpisode1} from './videos/animated-shorts-test/episode1';
import {BatasBesiEpisode1, BATAS_BESI_EP1_FRAMES} from './videos/animated-shorts-test/batasbesi-episode1';

export const Root: React.FC = () => (
  <>
    <Composition id="AnimatedShortsTest" component={BridgeShort} durationInFrames={300} fps={30} width={1080} height={1920} />
    <Composition id="ArkaStage4" component={BridgeShort} durationInFrames={150} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}}} />
    <Composition id="ArkaStage5" component={BridgeShort} durationInFrames={150} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}, motion: {stage5: true}}} />
    <Composition id="ArkaStage6" component={BridgeShort} durationInFrames={150} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}, motion: {stage5: true}, atmosphere: {stage6: true}}} />
    <Composition id="ArkaStage7" component={ArkaStage7} durationInFrames={450} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}, motion: {stage5: true}, atmosphere: {stage6: true}, audio: {stage7: true}}} />
    <Composition id="ArkaStage8" component={ArkaStage8} durationInFrames={450} fps={30} width={1080} height={1920} defaultProps={{character: {stage4: true}, motion: {stage5: true}, atmosphere: {stage6: true}, audio: {stage7: true}, master: {stage8: true}}} />
    <Composition id="ArkaEpisode1Backgrounds" component={ArkaEpisode1Backgrounds} durationInFrames={BG_FRAMES} fps={30} width={1080} height={1920} defaultProps={{episode1: {backgrounds: true}, character: {stage4: true}, motion: {stage5: true}, atmosphere: {stage6: true}}} />
    <Composition id="ArkaEpisode1" component={ArkaEpisode1} durationInFrames={EP1_FRAMES} fps={30} width={1080} height={1920} defaultProps={{episode1: {full: true}, character: {stage4: true}, motion: {stage5: true}, atmosphere: {stage6: true}}} />
    <Composition id="BatasBesiEpisode1" component={BatasBesiEpisode1} durationInFrames={BATAS_BESI_EP1_FRAMES} fps={30} width={1080} height={1920} defaultProps={{}} />
  </>
);
