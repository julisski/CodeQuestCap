import Phaser from 'phaser'
import './style.css'
import { WorldMapScene } from './scenes/WorldMapScene.js'
import { PlatformScene } from './scenes/PlatformScene.js'

export const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: 960,
  height: 540,
  parent: 'app',
  pixelArt: true,
  backgroundColor: '#1d2833',
  physics: { default: 'arcade', arcade: { gravity: { y: 1100 } } },
  input: { activePointers: 3 },
  scene: [WorldMapScene, PlatformScene],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: false, roundPixels: true },
})
