import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateEndCard,evaluateLogoIntro,SOFT_LAUNCH_TIMING as T} from '../src/shell/endCardChoreography.ts';
test('coin entrance overlaps the outgoing logo',()=>{
 assert.equal(evaluateEndCard(1666).active,false);
 assert.equal(evaluateEndCard(1667).active,true);
 assert.equal(evaluateLogoIntro(1800).active,true);
 assert.equal(evaluateLogoIntro(1833).active,false);
});
test('CTA rejects taps until its entrance finishes',()=>{
 assert.equal(evaluateEndCard(3000).ctaInteractive,false);
 assert.equal(evaluateEndCard(3083).ctaInteractive,true);
});
test('milestone goes from eight to nine after the reveal',()=>{
 const o={milestoneFrom:8,milestoneTo:9,milestoneTotal:10};
 assert.equal(evaluateEndCard(2899,o).milestoneFillFraction,0.8);
 assert.equal(evaluateEndCard(3400,o).milestoneFillFraction,0.9);
});
test('source coin count and title rhythm stay explicit',()=>{
 assert.equal(T.coinCount,9);assert.equal(T.titleStartMs,2163);
 assert.equal(T.titleLetterStaggerMs,50);assert.equal(T.titleLetterPopMs,350);
});
