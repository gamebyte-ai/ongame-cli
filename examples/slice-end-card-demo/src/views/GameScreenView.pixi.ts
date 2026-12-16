import * as PIXI from 'pixi.js';
import { ScreenView, type AudioService, type UpdateManager } from '@gamebyte/gamelabsjs/core';
import type { IGameScreenView } from './IGameScreenView';
import { SoftLaunchEndCard, SOFT_LAUNCH_FONT } from '../shell/softLaunchEndCard';
import { computeEndCardLayout, SOFT_LAUNCH_TIMING } from '../shell/endCardChoreography';
import { StudioRewardSparkle } from '../shell/rewardSparkle';
import { selfCheck } from '../selfCheck';
import { levelStart, levelEnd, screen, tap } from '../telemetry';

export let demo: GameScreenView | undefined;
const LOGO = { topWord: 'SLICE', bottomWord: 'DEMO' };
const CUES = [33, 50, 367, 600, 1667, 1783, 2300, 2833];

export class GameScreenView extends ScreenView implements IGameScreenView {
  private readonly backdrop = new PIXI.Graphics();
  private readonly playLayer = new PIXI.Container();
  private readonly heading = this.text('SLICE DEMO', 42, 0xffdf57);
  private readonly hint = this.text('One tap. A little celebration.', 18, 0xddeaff);
  private readonly button = new PIXI.Container();
  private readonly sound = new PIXI.Container();
  private readonly soundLabel = this.text('Sound on', 16, 0xffffff);
  private readonly card = new SoftLaunchEndCard();
  private readonly sparkles = new PIXI.Container();
  private readonly glints = Array.from({ length: 11 }, (_, i) => new StudioRewardSparkle({ size: i < 3 ? 55 : 30, count: i < 3 ? 3 : 2 }));
  private readonly sky = new PIXI.FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: [{offset: 0, color: 0x214d91}, {offset: 1, color: 0x0b1936}] });
  private readonly face = new PIXI.FillGradient({ type: 'linear', start: {x: 0,y: 0}, end: {x: 0,y: 1}, colorStops: [{offset:0,color:0x9bf04f},{offset:1,color:0x34ae0c}] });
  private audio: AudioService | null = null;
  private unsubscribeUpdates: (() => void) | null = null;
  private phase: 'play' | 'celebrating' | 'win' = 'play';
  private rounds = 0;
  private cue = 0;
  private viewW = 390;
  private viewH = 844;
  private attempt: ReturnType<typeof levelStart> | null = null;
  private readonly key = (event: KeyboardEvent) => {
    if (event.code !== 'Space' && event.code !== 'Enter') return;
    event.preventDefault();
    if (event.repeat) return;
    tap('keyboard');
    if (this.phase === 'play') this.win();
    else if (this.phase === 'win') this.resetRound();
  };

  private text(text: string, fontSize: number, fill: number): PIXI.Text {
    const node = new PIXI.Text({text, style: {fontFamily: SOFT_LAUNCH_FONT, fontSize, fill, fontWeight:'900', stroke:{color:0x0a244f,width:3}}});
    node.anchor.set(0.5); return node;
  }
  public connectCelebration(audio: AudioService, updates: UpdateManager): void {
    this.audio = audio;
    this.unsubscribeUpdates?.(); this.unsubscribeUpdates = updates.register(dt => this.tick(dt));
  }
  public override postInitialize(): void {
    super.postInitialize(); demo = this;
    this.addChild(this.backdrop, this.playLayer, this.card, this.sparkles, this.sound);
    this.playLayer.addChild(this.heading, this.hint, this.button);
    this.button.addChild(new PIXI.Graphics().roundRect(-132,-33,264,74,34).fill(0x14630a));
    this.button.addChild(new PIXI.Graphics().roundRect(-132,-39,264,72,34).fill(this.face).stroke({color:0xc2ff81,width:3}));
    this.button.addChild(this.text('TAP TO WIN', 28, 0xffffff));
    this.button.label = 'tap-to-win'; this.button.eventMode='static'; this.button.cursor='pointer';
    this.button.hitArea=new PIXI.Rectangle(-136,-42,272,84);
    this.button.on('pointertap',()=>this.win());
    this.sound.addChild(new PIXI.Graphics().roundRect(-66,-24,132,48,24).fill({color:0x102752,alpha:0.9}),this.soundLabel);
    this.sound.label='sound'; this.sound.eventMode='static'; this.sound.cursor='pointer';
    this.sound.hitArea=new PIXI.Rectangle(-66,-24,132,48);
    this.sound.on('pointertap',()=>{this.audio?.resume();this.audio?.setSfxMute(!this.audio.isSfxMuted());this.soundLabel.text=this.audio?.isSfxMuted()?'Sound off':'Sound on';this.tone(660,0.12);});
    for (const glint of this.glints) this.sparkles.addChild(glint);
    this.sparkles.eventMode='none';
    this.card.onContinue=()=>this.resetRound();
    document.addEventListener('keydown',this.key);
    this.resetRound();
  }
  private win(): void {
    if(this.phase!=='play') return;
    this.audio?.resume(); this.phase='celebrating'; this.cue=0;
    if(this.attempt) levelEnd(this.attempt,'complete');
    screen('win'); this.playLayer.visible=false;
    this.card.show({level:1,rewardCoins:20,stars:3,continueLabel:'Replay',milestone:{from:8,to:9,total:10},logo:LOGO});
  }
  private resetRound(): void {
    this.card.hide(); this.phase='play'; this.playLayer.visible=true; this.sparkles.visible=false;
    this.attempt=levelStart(1); screen('level');
  }
  private tick(dt: number): void {
    if(this.phase==='play' || document.hidden) return;
    this.card.update(dt);
    while(this.cue<CUES.length && this.card.elapsed>=CUES[this.cue]) {
      const i=this.cue++;
      if(i===0) {this.tone(523,0.35);this.tone(659,0.4,0.09);this.tone(784,0.5,0.18);}
      else this.tone(i<4?880: i===5?1318:660, i<4?0.12:0.22);
    }
    this.sparkles.visible=this.card.elapsed>=2700;
    if(this.sparkles.visible) for(const glint of this.glints) glint.update(dt);
    if(this.phase==='celebrating' && this.card.elapsed>=SOFT_LAUNCH_TIMING.settledMs) {
      this.phase='win';this.rounds++;selfCheck('goal',true);
    }
  }
  private tone(frequency: number, duration: number, delay=0): void {
    const ctx=this.audio?.context, output=this.audio?.sfxInput;
    if(!ctx||!output||ctx.state!=='running'||this.audio?.isSfxMuted()) return;
    const oscillator=ctx.createOscillator(),gain=ctx.createGain(),start=ctx.currentTime+delay;
    oscillator.type='sine'; oscillator.frequency.setValueAtTime(frequency,start);
    oscillator.frequency.exponentialRampToValueAtTime(frequency*0.8,start+duration);
    gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(0.055,start+0.012);
    gain.gain.exponentialRampToValueAtTime(0.001,start+duration);
    oscillator.connect(gain);gain.connect(output);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    oscillator.start(start);oscillator.stop(start+duration+0.02);
  }
  public setTitle(_title: string): void {}
  public snapshot(): unknown {return {phase:this.phase,rounds:this.rounds,animationMs:Math.round(this.card.elapsed),reward:this.phase==='win'?20:0};}
  public hitAreas(): {id:string;x:number;y:number;width:number;height:number}[] {
    const L=computeEndCardLayout(this.viewW,this.viewH);
    const items=[{id:'sound',x:this.viewW/2-66,y:this.viewH-68,width:132,height:48}];
    if(this.phase==='play') items.push({id:'tap-to-win',x:this.viewW/2-136,y:this.viewH*0.51-42,width:272,height:84});
    if(this.phase==='win') items.push({id:'replay',x:L.cx-L.ctaWidth/2,y:L.ctaY-L.ctaHeight/2,width:L.ctaWidth,height:L.ctaHeight});
    return items;
  }
  public override onResize(width:number,height:number,dpr:number):void {
    super.onResize(width,height,dpr);this.viewW=width;this.viewH=height;
    this.backdrop.clear().rect(0,0,width,height).fill(this.sky);
    this.heading.position.set(width/2,height*0.26);this.heading.scale.set(Math.min(1,(width-40)/this.heading.width));
    this.hint.position.set(width/2,height*0.34);this.button.position.set(width/2,height*0.51);this.sound.position.set(width/2,height-44);
    this.card.resize(width,height);
    const L=computeEndCardLayout(width,height);
    const offsets=[[-38,12],[-38,2],[-38,-8],[34,10],[34,0],[34,-10],[-2,-16],[0,4]];
    this.glints.forEach((g,i)=>{if(i<3)g.position.set(width/2+(i-1)*65*L.scale,L.starsY);else g.position.set(width/2+offsets[i-3][0]*L.scale,L.coinsY+offsets[i-3][1]*L.scale);});
  }
  public override destroy():void {
    document.removeEventListener('keydown',this.key);this.unsubscribeUpdates?.();if(demo===this)demo=undefined;
    this.sky.destroy();this.face.destroy();super.destroy();
  }
}
