import Phaser from 'phaser'
import './style.css'

// Progress keeps the original key and collectible flags so existing saves remain valid.
const SAVE_KEY = 'codequest-progress'
const DEFAULT_PROGRESS = {
  syntaxFragment: false, loopRune: false, apiCompass: false, hiddenByte: false,
  chestSyntaxFragment: false, chestLoopRune: false, coins: 0, mapNode: 'camp',
  completedLevels: [], masteredLevels: [], completedChallenges: [], monsterProgress: {},
}
function loadProgress() {
  try {
    const old = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')
    const progress = {
      ...DEFAULT_PROGRESS,
      ...old,
      completedLevels: Array.isArray(old.completedLevels) ? old.completedLevels : [],
      // Older saves used completedLevels to unlock the next world. Keep those
      // worlds available when upgrading to the explicit mastery system.
      masteredLevels: Array.isArray(old.masteredLevels) ? old.masteredLevels : (Array.isArray(old.completedLevels) ? old.completedLevels : []),
      completedChallenges: Array.isArray(old.completedChallenges) ? old.completedChallenges : [],
      monsterProgress: old.monsterProgress && typeof old.monsterProgress === 'object' && !Array.isArray(old.monsterProgress) ? old.monsterProgress : {},
    }
    progress.completedLevels = [...new Set(progress.completedLevels.filter(id => ['village','peaks','docks'].includes(id)))]
    progress.masteredLevels = [...new Set(progress.masteredLevels.filter(id => ['village','peaks','docks'].includes(id)))]
    for (const [levelId,reward] of [['village','syntaxFragment'],['peaks','loopRune'],['docks','apiCompass']]) {
      if (progress[reward] && !progress.completedChallenges.includes(`${levelId}:reward`)) progress.completedChallenges.push(`${levelId}:reward`)
    }
    progress.monsterProgress = Object.fromEntries(Object.entries(progress.monsterProgress)
      .filter(([levelId]) => LEVELS.some(level => level.id === levelId))
      .map(([levelId,defeated]) => [levelId,[...new Set((Array.isArray(defeated) ? defeated : []).filter(id => Number.isInteger(id) && id >= 0 && id < LEVELS.find(level => level.id === levelId).enemyXs.length))]]))
    if (typeof old.mapNode !== 'string') {
      progress.mapNode = progress.completedLevels.includes('docks') ? 'docks'
        : progress.completedLevels.includes('peaks') ? 'docks'
          : progress.completedLevels.includes('village') ? 'peaks' : 'camp'
    }
    return progress
  } catch { return { ...DEFAULT_PROGRESS } }
}
function saveProgress(progress) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress))
    return true
  } catch(error) {
    console.error('[CodeQuest] Progress save failed', error)
    return false
  }
}
function questLogText(p) {
  return `QUEST LOG\nSyntax Fragment — ${p.syntaxFragment ? 'Collected' : 'Not found'}\nLoop Rune — ${p.loopRune ? 'Collected' : 'Not found'}\nAPI Compass — ${p.apiCompass ? 'Collected' : 'Not found'}\nHidden Byte — ${p.hiddenByte ? 'Collected' : 'Not found'}\nCoins — ${p.coins || 0}`
}

const LEVELS = [
  { id: 'village', name: 'BYTEWOOD VILLAGE', sky: 0x8bd8ef, ground: 0x39834a, accent: 0x75c654, length: 3000, spawn: 72, reward: 'syntaxFragment', question: 'What does print() do in Python?', choices: ['Displays text on screen', 'Deletes a variable', 'Closes the game'], correct: 0,
    platforms: [[300,390,120],[520,330,120],[780,390,160],[1060,320,150],[1320,390,130],[1610,330,150],[1930,390,160],[2240,320,150],[2540,390,170]], gaps: [[430,510],[950,1030],[1460,1570],[2110,2220]], blocks: [[590,258],[1360,318],[2290,248]], coinRows: [[210,370,4],[620,300,3],[1130,290,4],[1720,300,4],[2360,290,4]], enemyXs: [700,1220,1840,2480], checkpoint: 1500 },
  { id: 'peaks', name: 'PYTHON PEAKS', sky: 0x7289c8, ground: 0x586d83, accent: 0xb9d6e9, length: 3300, spawn: 70, reward: 'loopRune', question: 'Which tool repeats code a known number of times?', choices: ['A for loop', 'print()', 'A string'], correct: 0,
    platforms: [[290,380,120],[510,310,130],[790,360,150],[1100,290,140],[1400,365,140],[1710,300,130],[2010,370,150],[2320,300,140],[2630,360,180],[2940,290,150]], gaps: [[420,500],[950,1080],[1580,1690],[2190,2300],[2840,2930]], blocks: [[560,238],[1460,292],[2380,228]], coinRows: [[320,345,3],[830,325,4],[1170,255,3],[1770,265,3],[2670,325,4]], enemyXs: [720,1330,1940,2740], checkpoint: 1650 },
  { id: 'docks', name: 'DATA DOCKS', sky: 0x4e9fc4, ground: 0x476e78, accent: 0x64c9ce, length: 3400, spawn: 70, reward: 'apiCompass', question: 'An API returns a weather code. What should your program do next?', choices: ['Read the response data', 'Delete the internet', 'Turn off the screen'], correct: 0,
    platforms: [[300,370,150],[560,300,130],[850,360,160],[1160,290,140],[1450,370,130],[1740,310,150],[2060,370,150],[2360,290,140],[2670,350,170],[3000,290,160]], gaps: [[460,550],[1010,1140],[1580,1710],[2210,2330],[2860,2980]], blocks: [[610,228],[1510,278],[2420,218]], coinRows: [[330,335,4],[600,265,3],[900,325,4],[1800,275,4],[2730,315,4]], enemyXs: [760,1390,1990,2780], checkpoint: 1800 },
]

function isLevelMastered(progress, levelId) {
  return progress.masteredLevels.includes(levelId)
}
function isLevelUnlocked(progress, levelIndex) {
  return LEVELS.slice(0, levelIndex).every(level => isLevelMastered(progress, level.id))
}

class PlatformScene extends Phaser.Scene {
  constructor(key, index) { super(key); this.levelIndex = index }
    init(data) {
    this.entryMapNode = data?.mapNode || null
  }
  create() {

    // Reset gameplay state every time this level is entered.
    this.levelDone = false
    this.returningToMap = false
    this.puzzleOpen = false
    this.dialogOpen = false
    this.challengeFn = null
    this.challengeWrongFn = null
    this.activeBlock = null
    this.respawnX = null
    this.lives = 5
    this.gameOver = false

    this.level = LEVELS[this.levelIndex]
    this.progress = loadProgress()
    // Guard at the scene boundary so direct starts cannot bypass map locks.
    if (!isLevelUnlocked(this.progress, this.levelIndex)) {
      this.scene.start('WorldMapScene')
      return
    }
    this.physics.world.resume()
    this.input.keyboard?.addCapture(['UP','DOWN','LEFT','RIGHT','SPACE'])
    this.physics.world.setBounds(0, 0, this.level.length, 700)
    this.cameras.main.setBounds(0, 0, this.level.length, 500)
    this.cameras.main.setBackgroundColor(this.level.sky)
    this.drawBackground()
    this.platforms = this.physics.add.staticGroup()
    this.addPlatform(this.level.length / 2, 484, this.level.length, 72, this.level.ground)
    // Gaps are real holes in the ground; platforms sit above the ground line.
    for (const [x,y,w] of this.level.platforms) this.addPlatform(x + w/2, y, w, 24, this.level.accent)
    this.blocks = this.physics.add.staticGroup()
    this.level.blocks.forEach(([x,y]) => {
      const block = this.add.rectangle(x,y,38,38,0xefad43).setStrokeStyle(3,0x70452c)
      this.physics.add.existing(block, true); block.body.setSize(38,38); this.blocks.add(block)
      block.setData('used', false)
      this.add.text(x,y-7,'?',{fontFamily:'monospace',fontSize:'22px',color:'#fff6c7'}).setOrigin(.5).setDepth(4)
    })
    // Remove ground pieces beneath each gap.
    // Ground segment colliders aligned to the authored gaps.
    this.platforms.clear(true, true)
    let cursor = 0
    for (const [left,right] of [...this.level.gaps, [this.level.length,this.level.length]]) {
      if (left > cursor) this.addPlatform((cursor+left)/2, 484, left-cursor, 72, this.level.ground)
      cursor = right
    }
    this.player = this.add.container(this.level.spawn, 420)
    const bodyArt = this.add.rectangle(0,0,26,34,0xffd166).setStrokeStyle(3,0x483a34)
    const visor = this.add.rectangle(4,-6,13,7,0x66c5d0).setStrokeStyle(1,0x243747)
    const scarf = this.add.rectangle(-3,9,17,5,0x5b4baf)
    this.player.add([bodyArt,visor,scarf]); this.physics.add.existing(this.player)
    this.player.body.setSize(22,31).setOffset(-11,-16).setCollideWorldBounds(false).setMaxVelocity(320,900).setDragX(1250)
    this.physics.add.collider(this.player, this.platforms)
    this.physics.add.collider(this.player, this.blocks, (player, block) => this.hitBlock(block), null, this)
    this.cameras.main.startFollow(this.player, true, .12, .08, -120, 70)
    this.cameras.main.setDeadzone(180, 120)
    this.cameras.main.setRoundPixels(true)
    this.coins = this.physics.add.staticGroup()
    this.level.coinRows.forEach(([x,y,count]) => { for(let i=0;i<count;i++) { const coin=this.add.circle(x+i*30,y,9,0xffdc62).setStrokeStyle(2,0x9b672e); this.physics.add.existing(coin,true); this.coins.add(coin) } })
    this.physics.add.overlap(this.player,this.coins,(_p,coin)=>{ if(!coin.active)return; coin.destroy(); this.progress.coins=(this.progress.coins||0)+1; saveProgress(this.progress); this.refreshQuest() })
    this.enemies = this.physics.add.group({allowGravity:true})
    this.defeatedMonsters = new Set(this.progress.monsterProgress[this.level.id] || [])
    this.level.enemyXs.forEach((x,i)=>{
      if(this.defeatedMonsters.has(i))return
      const e=this.add.rectangle(x,432,30,30,i%2?0x8e5fb7:0xd75a55).setStrokeStyle(3,0x512d38)
      this.physics.add.existing(e)
      this.enemies.add(e)
      e.body.setAllowGravity(false).setImmovable(true).setVelocity(0,0)
      // The visible monster stays small; its tall body prevents jumping over it.
      e.body.setSize(30,500)
      e.setData('alive',true);e.setData('monsterIndex',i);e.setData('battleOpen',false)
    })
    this.physics.add.collider(this.player,this.enemies,(_p,e)=>{
      if(!e.getData('alive')||e.getData('battleOpen')||this.puzzleOpen||this.gameOver)return
      e.setData('battleOpen',true)
      const monsterIndex=e.getData('monsterIndex')
      this.showChallenge(this.level.question,this.level.choices,this.level.correct,()=>this.defeatMonster(e),{
        onIncorrect:()=>this.loseLifeToMonster(monsterIndex),
      })
    },null,this)
    this.challenge = this.add.rectangle(this.level.length-180,425,44,100,0x67cc82).setStrokeStyle(3,0x276341).setDepth(1)
    this.add.text(this.level.length-180,390,'EXIT',{fontFamily:'monospace',fontSize:'12px',color:'#ffffff'}).setOrigin(.5).setDepth(2)
    this.physics.add.existing(this.challenge,true)
    this.physics.add.overlap(this.player,this.challenge,()=>this.finishLevel())
    this.checkpoint = this.add.rectangle(this.level.checkpoint,430,15,100,0xf3de82).setStrokeStyle(3,0x765e38)
    this.add.text(this.level.checkpoint,395,'⚑',{fontFamily:'monospace',fontSize:'20px',color:'#fff4c0'}).setOrigin(.5)
    this.add.text(16,14,this.level.name,{fontFamily:'monospace',fontSize:'17px',color:'#ffffff',backgroundColor:'#233746',padding:{x:8,y:5}}).setScrollFactor(0).setDepth(100)
    this.hud=this.add.text(16,52,'← → / A D move   SPACE / ↑ jump   E challenge',{fontFamily:'monospace',fontSize:'12px',color:'#ffffff',backgroundColor:'#233746',padding:{x:7,y:5}}).setScrollFactor(0).setDepth(100)
    this.questLog=this.add.text(0,0,questLogText(this.progress),{fontFamily:'monospace',fontSize:'10px',color:'#ffffff',backgroundColor:'#18232f',padding:{x:8,y:6},lineSpacing:3}).setScrollFactor(0).setDepth(101)
    this.livesHud=this.add.text(16,82,'',{fontFamily:'monospace',fontSize:'22px',color:'#ff5264',backgroundColor:'#18232f',padding:{x:8,y:4}}).setScrollFactor(0).setDepth(101)
    this.updateLivesHud()
    this.layoutHud(); this.scale.on('resize',this.layoutHud,this); this.scale.on('resize',this.layoutChallengeUI,this)
    this.notice=this.add.text(400,265,'',{fontFamily:'monospace',fontSize:'17px',color:'#fff4c0',backgroundColor:'#18232f',padding:{x:14,y:10},align:'center'}).setOrigin(.5).setScrollFactor(0).setDepth(300).setVisible(false)
    this.dialogOpen=false; this.puzzleOpen=false
    this.space=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE)
    this.up=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.UP)
    this.eKey=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.E)
    this.keys=this.input.keyboard?.addKeys({a:'A',d:'D',left:'LEFT',right:'RIGHT',one:'ONE',two:'TWO',three:'THREE'})
    this.touch={left:false,right:false,jump:false}
    this.addTouchControls()
    this.input.on('pointerdown',()=>this.game.canvas.focus())
    this.game.canvas.setAttribute('tabindex','0')
    this.physics.add.overlap(this.player,this.checkpoint,()=>{this.respawnX=this.level.checkpoint+30;this.checkpoint.setFillStyle(0x72d68b)})
    this.respawnX=this.level.spawn
  }
  drawBackground(){
    const g=this.add.graphics().setDepth(-10); g.fillStyle(this.level.accent,.28)
    for(let i=0;i<this.level.length;i+=260){g.fillCircle(i+75,110+(i%3)*28,45);g.fillCircle(i+130,130+(i%2)*26,32)}
    // Silhouette scenery made from original low-resolution geometric forms.
    const colors=[0x527a69,0x466a62,0x365c5c]
    for(let x=0,i=0;x<this.level.length;x+=210,i++){g.fillStyle(colors[i%3],.58);g.fillTriangle(x,455,x+100,250+(i%3)*38,x+200,455)}
  }
  addPlatform(x,y,w,h,color){ const r=this.add.rectangle(x,y,w,h,color).setStrokeStyle(2,0x334536); this.physics.add.existing(r,true); this.platforms.add(r); this.add.rectangle(x,y-h/2+3,w-4,5,0xc1df72).setDepth(2); return r }
  layoutHud(){ this.questLog.setPosition(Math.max(10,this.scale.width-180),12) }
  addTouchControls(){
    const make=(x,label,key)=>{const b=this.add.text(x,this.scale.height-64,label,{fontFamily:'monospace',fontSize:'20px',color:'#fff',backgroundColor:'#1b2b3a',padding:{x:15,y:12}}).setScrollFactor(0).setDepth(200).setInteractive();const down=ev=>{this.touch[key]=true;ev.event?.preventDefault?.()};const up=()=>this.touch[key]=false;b.on('pointerdown',down);b.on('pointerup',up);b.on('pointerout',up);return b}
    this.touchButtons=[make(16,'◀','left'),make(88,'▶','right'),make(this.scale.width-90,'JUMP','jump')]
    this.onTouchResize=()=>{this.touchButtons?.[2]?.setPosition(this.scale.width-90,this.scale.height-64)}
    this.scale.on('resize',this.onTouchResize)
    
this.events.once('shutdown',()=>{
  console.info('[CodeQuest trace] Challenge scene shutdown completed',{
    key:this.sys.settings.key,
    status:this.sys.settings.status,
  })

  this.scale.off('resize',this.layoutHud,this)
  this.scale.off('resize',this.onTouchResize)
  this.scale.off('resize',this.layoutCompletionUI,this)
  this.scale.off('resize',this.layoutGameOverUI,this)
  this.scale.off('resize',this.layoutChallengeUI,this)

  this.touch.left=false
  this.touch.right=false
  this.touch.jump=false

  this.input.keyboard?.removeCapture(['UP','DOWN','LEFT','RIGHT','SPACE'])
  this.tweens.killAll()
})

  }
  hitBlock(block){
    if(block.getData('used'))return
    block.setData('used',true);block.setFillStyle(0x8f7854)
    this.tweens.add({targets:block,y:block.y-8,duration:70,yoyo:true})
    const reward=this.level.reward
    if(reward==='syntaxFragment'&&!this.progress.syntaxFragment || reward==='loopRune'&&!this.progress.loopRune || reward==='apiCompass'&&!this.progress.apiCompass){
      this.puzzleOpen=true;this.activeBlock=block;this.showChallenge(this.level.question,this.level.choices,this.level.correct,()=>{this.progress[reward]=true;this.recordChallenge(`${this.level.id}:reward`);this.refreshQuest();this.toast(`Correct! ${reward==='syntaxFragment'?'Syntax Fragment':reward==='loopRune'?'Loop Rune':'API Compass'} unlocked.`)})
    } else {this.progress.coins=(this.progress.coins||0)+1;saveProgress(this.progress);this.refreshQuest();this.toast('A bonus byte!')}
  }
  showChallenge(question,choices,correct,onWin,options={}){
    this.puzzleOpen=true;this.challengeFn=onWin;this.challengeWrongFn=options.onIncorrect||null
    this.challengeQuestion=question
    this.challengeChoices=choices
    this.challengePanel=this.add.rectangle(0,0,700,320,0x18232f,.98).setStrokeStyle(4,0xffdf83).setScrollFactor(0).setDepth(299)
    this.notice.setText(`${question}\n\nChoose an answer (or press 1, 2, or 3)`).setDepth(300).setVisible(true)
    this.challengeChoiceButtons=choices.map((choice,index)=>{
      const button=this.add.text(0,0,`${index+1}. ${choice}`,{
        fontFamily:'monospace',fontSize:'17px',color:'#ffffff',backgroundColor:'#31566a',
        padding:{x:12,y:12},align:'center',wordWrap:{width:640},
      }).setOrigin(.5).setScrollFactor(0).setDepth(301).setInteractive({useHandCursor:true})
      button.on('pointerdown',()=>this.answer(index+1))
      return button
    })
    this.layoutChallengeUI()
    this.physics.world.pause()
  }
  layoutChallengeUI(){
    if(!this.challengePanel?.active||!this.notice?.active||!this.challengeChoiceButtons?.length)return
    const width=this.scale.width,height=this.scale.height,cx=width/2,cy=height/2
    const panelWidth=Math.max(180,Math.min(760,width-24))
    const panelHeight=Math.max(200,Math.min(360,height-20))
    this.challengePanel.setPosition(cx,cy).setSize(panelWidth,panelHeight)
    this.notice.setPosition(cx,cy-panelHeight/2+44).setWordWrapWidth(Math.max(140,panelWidth-36))
    const buttonWidth=Math.max(150,panelWidth-36)
    const gap=6,headerReserve=Math.min(88,panelHeight*.28)
    const buttonHeight=Math.max(36,Math.min(72,(panelHeight-headerReserve-16-gap*2)/3))
    const firstY=cy-panelHeight/2+headerReserve+buttonHeight/2
    this.challengeChoiceButtons.forEach((button,index)=>{
      button.setFixedSize(buttonWidth,buttonHeight).setWordWrapWidth(Math.max(110,buttonWidth-24))
      button.setPadding(12,Math.max(8,(buttonHeight-24)/2),12,Math.max(8,(buttonHeight-24)/2))
      button.setPosition(cx,firstY+index*(buttonHeight+gap))
      if(button.input?.hitArea){button.input.hitArea.width=buttonWidth;button.input.hitArea.height=buttonHeight}
    })
  }
  clearChallengeUI(){
    this.challengePanel?.destroy();this.challengePanel=null
    this.challengeChoiceButtons?.forEach(button=>button.destroy())
    this.challengeChoiceButtons=[]
  }
  answer(n){
    if(!this.puzzleOpen)return
    const right=this.level.correct+1
    if(n===right){
      const fn=this.challengeFn;this.puzzleOpen=false;this.challengeFn=null;this.challengeWrongFn=null
      this.clearChallengeUI();this.physics.world.resume();this.notice.setVisible(false);fn?.()
    } else {
      const wrongFn=this.challengeWrongFn
      wrongFn?.()
      if(!this.gameOver)this.notice.setText(`${this.challengeQuestion}\n\nNot quite. Choose again (or press 1, 2, or 3).`)
    }
  }
  updateLivesHud(){
    if(this.livesHud?.active)this.livesHud.setText(`${'♥ '.repeat(this.lives)}${'♡ '.repeat(5-this.lives)}`)
  }
  recordChallenge(challengeId){
    if(!this.progress.completedChallenges.includes(challengeId))this.progress.completedChallenges.push(challengeId)
    saveProgress(this.progress)
  }
  defeatMonster(monster){
    if(!monster?.active||!monster.getData('alive'))return
    const index=monster.getData('monsterIndex')
    monster.setData('alive',false);monster.body.enable=false
    this.defeatedMonsters.add(index)
    this.progress.monsterProgress[this.level.id]=[...this.defeatedMonsters]
    this.recordChallenge(`${this.level.id}:monster:${index}`)
    this.tweens.add({targets:monster,alpha:0,scaleY:.2,duration:160,onComplete:()=>monster.destroy()})
    this.player.body.setVelocityY(-240)
  }
  loseLifeToMonster(monsterIndex){
    if(this.gameOver)return
    this.lives=Math.max(0,this.lives-1);this.updateLivesHud()
    console.info('[CodeQuest] Incorrect monster answer; life lost',{level:this.level.id,monsterIndex,lives:this.lives})
    if(this.lives===0)this.showGameOver()
  }
  showGameOver(){
    this.gameOver=true;this.puzzleOpen=false;this.challengeFn=null;this.challengeWrongFn=null
    this.clearChallengeUI()
    this.physics.world.pause()
    this.gameOverPanel=this.add.rectangle(0,0,500,190,0x18232f,.98).setStrokeStyle(4,0xff5264).setScrollFactor(0).setDepth(390)
    this.gameOverText=this.add.text(0,0,'GAME OVER\nAll lives lost. Restart this level?',{fontFamily:'monospace',fontSize:'18px',color:'#fff4c0',align:'center',lineSpacing:8}).setOrigin(.5).setScrollFactor(0).setDepth(391)
    this.restartButton=this.add.text(0,0,'RESTART LEVEL',{fontFamily:'monospace',fontSize:'15px',color:'#ffffff',backgroundColor:'#36794c',padding:{x:16,y:10}}).setOrigin(.5).setScrollFactor(0).setDepth(392).setInteractive({useHandCursor:true})
    this.restartButton.on('pointerdown',()=>this.restartCurrentLevel())
    this.layoutGameOverUI();this.scale.on('resize',this.layoutGameOverUI,this)
    this.input.keyboard?.once('keydown-ENTER',()=>this.restartCurrentLevel())
  }
  layoutGameOverUI(){
    if(!this.gameOverPanel?.active)return
    const cx=this.scale.width/2,cy=this.scale.height/2
    this.gameOverPanel.setPosition(cx,cy).setSize(Math.min(540,this.scale.width-24),190)
    this.gameOverText.setPosition(cx,cy-24)
    this.restartButton.setPosition(cx,cy+48)
  }
  restartCurrentLevel(){
    if(!this.gameOver)return
    this.progress.monsterProgress[this.level.id]=[]
    saveProgress(this.progress)
    this.scene.restart({mapNode:this.entryMapNode||this.level.id})
  }
  allMonstersDefeated(){return this.defeatedMonsters.size===this.level.enemyXs.length}
  toast(text){this.notice.setText(text).setVisible(true);this.time.delayedCall(1700,()=>{if(!this.puzzleOpen)this.notice.setVisible(false)})}
  refreshQuest(){this.questLog.setText(questLogText(this.progress))}
  hurtPlayer(){this.player.setPosition(this.respawnX,400);this.player.body.setVelocity(0,0);this.toast('Checkpoint reached. Keep going!')}
  finishLevel(){
    if(this.levelDone)return
    if(!this.allMonstersDefeated()){
      if(!this.exitBlockedMessageShown){
        this.exitBlockedMessageShown=true
        this.toast('Defeat every monster before reaching the exit!')
      }
      return
    }
    if(!this.progress[this.level.reward]){
      this.showChallenge(this.level.question,this.level.choices,this.level.correct,()=>{
        this.progress[this.level.reward]=true
        this.recordChallenge(`${this.level.id}:reward`)
        this.refreshQuest()
        this.finishLevel()
      })
      return
    }

    this.levelDone=true
    this.returningToMap=false
    this.progress.completedLevels=[...new Set([...this.progress.completedLevels,this.level.id])]
    this.progress.masteredLevels=[...new Set([...this.progress.masteredLevels,this.level.id])]
    this.progress.mapNode=this.entryMapNode || this.level.id
    // Persist the pass and next map location before presenting the transition action.
    const persisted=saveProgress(this.progress)
    console.info('[CodeQuest trace] Passed level progress saved',{
      persisted,
      completedLevels:this.progress.completedLevels,
      mapNode:this.progress.mapNode,
    })
    if(!persisted)console.error('[CodeQuest trace] Completion saved in memory but localStorage persistence failed')
    this.physics.world.pause()

    this.completionPanel=this.add.rectangle(0,0,500,170,0x18232f,.98)
      .setStrokeStyle(4,0xffdf83).setScrollFactor(0).setDepth(290)
    this.notice.setText(`${this.level.name} MASTERED!\nEvery monster defeated. Your next route is unlocked.`)
      .setDepth(301).setVisible(true)
    this.returnButton=this.add.text(0,0,'RETURN TO WORLD MAP',{
      fontFamily:'monospace',fontSize:'15px',color:'#ffffff',
      backgroundColor:'#36794c',padding:{x:16,y:10},
    }).setOrigin(.5).setScrollFactor(0).setDepth(302)
      .setInteractive({useHandCursor:true})
    this.returnButton.on('pointerdown',(pointer)=>{
      console.info('[CodeQuest trace] Return button pointerdown detected', {
        inputEnabled: this.input.enabled,
        hitObject: pointer?.wasTouch ? 'touch' : 'pointer',
      })
      pointer.event?.preventDefault?.()
      this.returnToWorldMap()
    })
    this.layoutCompletionUI()
    this.scale.on('resize',this.layoutCompletionUI,this)
    this.input.keyboard?.once('keydown-ENTER',()=>this.returnToWorldMap())
  }
  
layoutCompletionUI(){
  if (!this.completionPanel?.active || !this.notice?.active || !this.returnButton?.active) return

  const width=this.scale.width
  const height=this.scale.height
  const cx=width/2
  const cy=height/2

  this.completionPanel.setPosition(cx,cy)
  this.completionPanel.setSize(Math.min(540,width-24),170)

  this.notice.setPosition(cx,cy-25)
  this.notice.setWordWrapWidth(Math.max(200,Math.min(470,width-48)))

  this.returnButton.setPosition(cx,cy+48)
}

  returnToWorldMap(){
    console.info('[CodeQuest trace] returnToWorldMap called', {
      levelDone: this.levelDone,
      returningToMap: this.returningToMap,
    })
    if(!this.levelDone||this.returningToMap){
      console.warn('[CodeQuest trace] Return blocked by completion guard')
      return
    }
    this.returningToMap=true
    // A completed run has ended. Keep the persistent challenge history and
    // mastery, but let a later replay spawn every monster again.
    this.progress.monsterProgress[this.level.id]=[]
    saveProgress(this.progress)
    this.time.delayedCall(1200, () => {
  if (this.scene.isActive() && !this.scene.manager.isActive('WorldMapScene')) {
    console.error('[CodeQuest] Map transition did not complete. Allowing another attempt.')
    this.returningToMap = false
    this.returnButton?.setInteractive({ useHandCursor: true })
  }
})
    const manager=this.scene.manager
    const mapScene=manager.getScene('WorldMapScene')
    const mapState=mapScene ? {
      key:mapScene.sys.settings.key,
      status:mapScene.sys.settings.status,
      active:manager.isActive('WorldMapScene'),
      paused:manager.isPaused('WorldMapScene'),
      sleeping:manager.isSleeping('WorldMapScene'),
    } : null
    console.info('[CodeQuest trace] Resolved map scene before transition',mapState)
    if(!mapScene){
      console.error('[CodeQuest trace] WorldMapScene is not registered with this SceneManager')
      this.returningToMap=false
      return
    }

    // Completion and the destination were saved before this method is called.
    // Phaser must process stop/start at the next SceneManager update; doing these
    // operations synchronously inside pointer dispatch can re-enter scene creation
    // before the current frame has finished rendering.
    try {
      this.scene.start('WorldMapScene')
      console.info('[CodeQuest trace] Phaser queued WorldMapScene start; current frame will finish before shutdown')
    } catch(error) {
      console.error('[CodeQuest trace] Failed to queue WorldMapScene start', error)
      this.returningToMap=false
    }
  }
  nextMapNode(){return this.level.id==='village'?'peaks':this.level.id==='peaks'?'docks':'docks'}
  update(){
    if(this.gameOver)return
    if(this.puzzleOpen){for(let i=1;i<=3;i++){if(Phaser.Input.Keyboard.JustDown(this.keys[['one','two','three'][i-1]]))this.answer(i)}return}
    if(this.levelDone)return
    const body=this.player.body
    const left=this.keys.left.isDown||this.keys.a.isDown||this.touch.left
    const right=this.keys.right.isDown||this.keys.d.isDown||this.touch.right
    if(left===right)body.setAccelerationX(0);else body.setAccelerationX((left?-1:1)*1500)
    if(body.velocity.x>260)body.setVelocityX(260);if(body.velocity.x< -260)body.setVelocityX(-260)
    const jump=Phaser.Input.Keyboard.JustDown(this.space)||Phaser.Input.Keyboard.JustDown(this.up)||this.touch.jump
    if(jump&&body.blocked.down)body.setVelocityY(-510)
    this.touch.jump=false
    if(Phaser.Input.Keyboard.JustDown(this.eKey)&&Phaser.Math.Distance.Between(this.player.x,this.player.y,this.challenge.x,this.challenge.y)<100){this.showChallenge(this.level.question,this.level.choices,this.level.correct,()=>{this.progress[this.level.reward]=true;this.recordChallenge(`${this.level.id}:reward`);this.refreshQuest();this.toast('Challenge solved! Reward unlocked.')})}
    if(this.player.y>610)this.hurtPlayer()
  }
}

class VillageScene extends PlatformScene { constructor(){super('VillageScene',0)} }
class PythonPeaksScene extends PlatformScene { constructor(){super('PythonPeaksScene',1)} }
class DataDocksScene extends PlatformScene { constructor(){super('DataDocksScene',2)} }
class WorldMapScene extends Phaser.Scene {
  constructor() { super('WorldMapScene') }
  create() {
    console.info('[CodeQuest trace] WorldMapScene.create entered')
    this.events.once('create',()=>console.info('[CodeQuest trace] WorldMapScene is active after create',{
      active:this.scene.isActive(),
      status:this.sys.settings.status,
    }))
    this.progress = loadProgress()
    this.cameras.main.setBackgroundColor('#9bdcf0')
    this.input.keyboard?.addCapture(['UP','DOWN','LEFT','RIGHT','SPACE'])
    this.add.text(22,14,'CODEQUEST  •  BYTEWOOD WORLD MAP',{fontFamily:'monospace',fontSize:'18px',color:'#fff6ce',backgroundColor:'#294f3d',padding:{x:9,y:6}}).setScrollFactor(0).setDepth(100)

    // Compact hand-authored world map that scales with the camera viewport.
    const map = this.add.container(0,0)
    const bg=this.add.graphics(); bg.fillGradientStyle(0x9bdcf0,0x9bdcf0,0xc6eb9a,0xc6eb9a,1); bg.fillRect(0,0,960,540); map.add(bg)
    // Layered hills and a river winding through Bytewood.
    const terrain=this.add.graphics(); terrain.fillStyle(0x87c96d,1)
    terrain.fillEllipse(165,120,350,180); terrain.fillEllipse(745,110,360,190); terrain.fillEllipse(500,438,580,200)
    terrain.fillStyle(0x62ad5c,1); terrain.fillEllipse(160,150,250,115); terrain.fillEllipse(760,150,270,120); terrain.fillEllipse(490,430,430,130)
    terrain.lineStyle(44,0x4ab8d1,1); terrain.beginPath().moveTo(860,0).lineTo(800,100).lineTo(735,180).lineTo(650,245).lineTo(620,340).lineTo(540,420).lineTo(455,540).strokePath()
    terrain.lineStyle(6,0x9be6e9,0.9); terrain.beginPath().moveTo(860,0).lineTo(800,100).lineTo(735,180).lineTo(650,245).lineTo(620,340).lineTo(540,420).lineTo(455,540).strokePath(); map.add(terrain)
    // Mountain ridge, forest clusters, village buildings, and a bridge.
    const scenery=this.add.graphics()
    scenery.fillStyle(0x526b79,1); scenery.fillTriangle(650,184,720,30,790,184); scenery.fillTriangle(722,192,810,10,896,192)
    scenery.fillStyle(0xe6f3e7,1); scenery.fillTriangle(692,92,720,30,748,92); scenery.fillTriangle(780,72,810,10,842,78)
    map.add(scenery)
    const tree=(x,y,s=1)=>{const c=this.add.container(x,y);c.add(this.add.rectangle(0,12*s,8*s,18*s,0x815a38));c.add(this.add.circle(0,-2*s,17*s,0x287a45));c.add(this.add.circle(-10*s,-7*s,11*s,0x3f9b50));c.add(this.add.circle(10*s,-8*s,12*s,0x55ad51));map.add(c)}
    ;[[65,86],[110,62],[140,100],[245,73],[280,115],[300,158],[80,205],[110,235],[820,225],[865,245],[900,215],[370,420],[330,450],[750,442],[790,410]].forEach(([x,y],i)=>tree(x,y,i%4===0?1.2:1))
    const house=(x,y,roof,label)=>{const c=this.add.container(x,y);c.add(this.add.rectangle(0,7,48,34,0xe8d39a).setStrokeStyle(2,0x6c5134));c.add(this.add.triangle(0,-14,-30,4,0,-27,30,4,roof).setStrokeStyle(2,0x614632));c.add(this.add.rectangle(0,15,10,18,0x76513b));c.add(this.add.text(0,34,label,{fontFamily:'monospace',fontSize:'8px',color:'#fff'}).setOrigin(.5));map.add(c)}
    house(380,165,0xc76751,'CAMP');house(470,132,0xd4a947,'INN');house(530,178,0x648b57,'SHOP')
    // Roads branch around the village and reconnect at the eastern route hub.
    const roads=this.add.graphics();roads.lineStyle(23,0x9b7449,1);roads.beginPath().moveTo(130,300).lineTo(230,300).lineTo(300,250).lineTo(390,220).lineTo(500,255).lineTo(595,250).lineTo(690,300).lineTo(805,300).strokePath();roads.beginPath().moveTo(390,220).lineTo(380,120).lineTo(470,72).lineTo(595,250).strokePath();roads.beginPath().moveTo(500,255).lineTo(490,350).lineTo(595,250).strokePath()
    roads.lineStyle(3,0xd6bc7c,1);roads.beginPath().moveTo(130,300).lineTo(230,300).lineTo(300,250).lineTo(390,220).lineTo(500,255).lineTo(595,250).lineTo(690,300).lineTo(805,300).strokePath();roads.beginPath().moveTo(390,220).lineTo(380,120).lineTo(470,72).lineTo(595,250).strokePath();roads.beginPath().moveTo(500,255).lineTo(490,350).lineTo(595,250).strokePath();map.add(roads)
    const bridge=this.add.container(660,253);bridge.add(this.add.rectangle(0,0,52,26,0xb99b6a).setStrokeStyle(2,0x6c533d));for(let x=-18;x<=18;x+=12)bridge.add(this.add.rectangle(x,0,4,24,0x806044));map.add(bridge)
    const labels=[['START CAMP',125,335],['BYTEWOOD',405,278],['MOSS CAVE',490,390],['PEAK TRAIL',458,45],['RIVER BRIDGE',665,220],['FINAL GATE',820,335]]
    labels.forEach(([t,x,y])=>map.add(this.add.text(x,y,t,{fontFamily:'monospace',fontSize:'9px',color:'#294833',stroke:'#e8f2c9',strokeThickness:2}).setOrigin(.5)))

    this.nodes=[{id:'camp',x:130,y:300,label:'Starting Camp',desc:'A safe place to begin your CodeQuest.',scene:null},{id:'village',x:390,y:220,label:'Bytewood Village',desc:'Explore the village and solve the print() challenge.',scene:'VillageScene'},{id:'cave',x:490,y:350,label:'Mosslight Cache',desc:'A hidden branch with a bonus collectible.',scene:'VillageScene'},{id:'peaks',x:380,y:120,label:'Python Peaks',desc:'A mountain route opens after Bytewood Village.',scene:'PythonPeaksScene'},{id:'docks',x:805,y:300,label:'Data Docks',desc:'Cross the bridge after completing Python Peaks.',scene:'DataDocksScene'}]
    this.routeGraph={camp:['west'],west:['camp','fork'],fork:['west','village'],village:['fork','eastFork','north'],eastFork:['village','cave','hub'],cave:['eastFork','hub'],north:['village','peakGate'],peakGate:['north','summit'],summit:['peakGate','hub'],hub:['eastFork','cave','summit','bridge'],bridge:['hub','docks'],docks:['bridge']}
    this.routePoints={camp:{x:130,y:300},west:{x:230,y:300},fork:{x:300,y:250},village:{x:390,y:220},eastFork:{x:500,y:255},cave:{x:490,y:350},north:{x:390,y:170},peakGate:{x:380,y:120},summit:{x:470,y:72},hub:{x:595,y:250},bridge:{x:690,y:300},docks:{x:805,y:300}}
    this.nodeForRoute={camp:'camp',village:'village',cave:'cave',peaks:'peakGate',docks:'docks'}
    this.nodeObjects=[]
    this.nodes.forEach((node,i)=>{
      const levelIndex=node.id==='village'?0:node.id==='peaks'?1:node.id==='docks'?2:null
      const unlocked=levelIndex===null||isLevelUnlocked(this.progress,levelIndex)
      const done=node.id==='village'&&isLevelMastered(this.progress,'village')||node.id==='peaks'&&isLevelMastered(this.progress,'peaks')||node.id==='docks'&&isLevelMastered(this.progress,'docks')
      const color=done?0x6cda76:unlocked?0x439de0:0x58616a
      const marker=this.add.circle(node.x,node.y,done?18:16,color).setStrokeStyle(4,0xfff0ad).setDepth(5)
      if(unlocked)marker.setInteractive({useHandCursor:true}).on('pointerdown',()=>this.travelTo(node))
      this.add.text(node.x,node.y-6,done?'✓':String(i),{fontFamily:'monospace',fontSize:'13px',fontStyle:'bold',color:'#fff'}).setOrigin(.5).setDepth(6)
      this.nodeObjects.push({node,marker,unlocked})
    })
    const savedNode=this.nodes.find(node=>node.id===this.progress.mapNode)||this.nodes[0]
    this.makeMapHero(savedNode.x,savedNode.y)
    this.mapHero.x=savedNode.x;this.mapHero.y=savedNode.y;this.mapHero.setDepth(10)
    this.currentNode=savedNode
    this.preview=this.add.container(0,0).setScrollFactor(0).setDepth(200).setVisible(false)
    this.preview.add(this.add.rectangle(0,0,370,116,0x1d3442,.96).setStrokeStyle(3,0xffe08a))
    this.previewName=this.add.text(-169,-43,'',{fontFamily:'monospace',fontSize:'15px',color:'#fff4c0'});this.previewDesc=this.add.text(-169,-15,'',{fontFamily:'monospace',fontSize:'11px',color:'#fff',wordWrap:{width:330}})
    this.previewButton=this.add.text(92,28,'PLAY',{fontFamily:'monospace',fontSize:'13px',color:'#fff',backgroundColor:'#36794c',padding:{x:14,y:7}})
      .setInteractive({useHandCursor:true})
    this.preview.add([this.previewName,this.previewDesc,this.previewButton])
    this.onPlaySelected=()=>{
      const node=this.selectedNode
      const target=node?.scene
      console.info('[CodeQuest] PLAY clicked', {node:node?.id,target,inputEnabled:this.input.enabled})
      if(!node||!target){
        console.error('[CodeQuest] PLAY has no selected level scene', {node})
        return
      }
      try {
        this.scene.start(target,{fromMap:true,mapNode:node.id})
        console.info('[CodeQuest] Level scene start queued', {target})
      } catch(error) {
        console.error('[CodeQuest] Failed to start selected level', {target,error})
      }
    }
    this.previewButton.on('pointerdown',this.onPlaySelected)
    this.quest=this.add.text(16,0,questLogText(this.progress),{fontFamily:'monospace',fontSize:'10px',color:'#fff',backgroundColor:'#20384a',padding:{x:8,y:6},lineSpacing:3}).setScrollFactor(0).setDepth(100)
    this.layoutMapHud();this.scale.on('resize',this.layoutMapHud,this)
    const help=this.add.text(18,0,'Tap a lit marker to travel. New routes open as you complete levels.',{fontFamily:'monospace',fontSize:'11px',color:'#fff',backgroundColor:'#294f3d',padding:{x:8,y:5}}).setScrollFactor(0).setDepth(100);this.help=help
    this.layoutMapHud()
    this.cameras.main.setBounds(0,0,960,540)
    this.onMapEnter=()=>{if(this.selectedNode?.scene)this.scene.start(this.selectedNode.scene,{fromMap:true})}
    this.input.keyboard?.on('keydown-ENTER',this.onMapEnter)
    this.events.once('shutdown',()=>{this.walkTween?.stop();this.tweens.killTweensOf(this.mapHero);this.input.keyboard?.off('keydown-ENTER',this.onMapEnter);this.scale.off('resize',this.layoutMapHud,this)})
    console.info('[CodeQuest trace] World map scene populated',{
      displayObjects:this.children.length,
      mapObjects:map.list.length,
      levelMarkers:this.nodeObjects.length,
      playerPosition:{x:this.mapHero.x,y:this.mapHero.y,node:this.currentNode.id},
      inputEnabled:this.input.enabled,
      activeLevelMarkers:this.nodeObjects.filter(item=>item.unlocked).length,
    })
  }
  makeMapHero(x,y){
    this.mapHero=this.add.container(x,y)
    this.heroShadow=this.add.ellipse(0,15,25,8,0x243c37,.35)
    this.heroCape=this.add.rectangle(-3,0,9,17,0x7355bd).setStrokeStyle(1,0x342750)
    this.heroBody=this.add.rectangle(2,-2,13,17,0xffcf63).setStrokeStyle(2,0x49382a)
    this.heroHead=this.add.rectangle(3,-14,14,11,0xf0bd91).setStrokeStyle(2,0x49382a)
    this.heroVisor=this.add.rectangle(7,-15,8,4,0x5cc6d2)
    this.heroLegs=this.add.container(0,8);this.legA=this.add.rectangle(-2,0,5,8,0x344c7d);this.legB=this.add.rectangle(5,0,5,8,0x344c7d);this.heroLegs.add([this.legA,this.legB])
    this.mapHero.add([this.heroShadow,this.heroCape,this.heroBody,this.heroHead,this.heroVisor,this.heroLegs])
    this.walkTween=this.tweens.add({targets:this.heroLegs,angle:12,duration:130,yoyo:true,repeat:-1,paused:true})
  }
  travelTo(node){
    const entry=this.nodeObjects.find(o=>o.node===node);if(!entry?.unlocked||this.travelling)return
    this.travelling=true;this.selectedNode=node;this.preview.setVisible(false)
    const startRouteKey = this.nodeForRoute[this.currentNode.id] || this.currentNode.id
const destinationRouteKey = this.nodeForRoute[node.id] || node.id
const route = this.findRoute(startRouteKey, destinationRouteKey)
    if(route.length===1){this.travelling=false;this.progress.mapNode=node.id;saveProgress(this.progress);this.showPreview(node);return}
    const sequence=[];let from={x:this.mapHero.x,y:this.mapHero.y};for(const key of route.slice(1)){const target=this.routePoints[key];sequence.push({targets:this.mapHero,x:target.x,y:target.y,duration:Math.max(220,Phaser.Math.Distance.Between(from.x,from.y,target.x,target.y)*3.2),ease:'Linear'});from=target}
    this.walkTween.resume();this.tweens.chain({targets:this.mapHero,tweens:sequence,onComplete:()=>{this.walkTween.pause();this.travelling=false;this.currentNode=node;this.progress.mapNode=node.id;saveProgress(this.progress);this.selectedNode=node;this.showPreview(node)}})
  }
  findRoute(start,goal){
    const queue=[[start]],visited=new Set([start])
    while(queue.length){const route=queue.shift(),at=route[route.length-1];if(at===goal)return route;for(const next of this.routeGraph[at]||[]){if(!visited.has(next)){visited.add(next);queue.push([...route,next])}}}
    return [start]
  }
  showPreview(node){this.previewName.setText(node.label);this.previewDesc.setText(node.desc);this.previewButton.setVisible(Boolean(node.scene));const viewW=this.scale.width,viewH=this.scale.height;const sx=viewW/960,sy=viewH/540;this.preview.setScale(Math.min(sx,sy));this.preview.setPosition(Math.min(viewW-190,Math.max(190,node.x*sx)),Math.max(115,Math.min(viewH-85,node.y*sy-75))).setVisible(true)}
  layoutMapHud(){this.quest.setPosition(Math.max(12,this.scale.width-190),12);this.help?.setPosition(16,this.scale.height-36)}
  update(_t,delta){if(this.travelling){this.legA.x=Math.sin(this.time.now/55)*3;this.legB.x=-this.legA.x;this.heroBody.x=2+Math.sin(this.time.now/65)*1.2}}
}

class LevelSelectScene extends Phaser.Scene {
  constructor(){super('LevelSelectScene')}
  create(){
    this.scene.start('WorldMapScene')
  }
}

new Phaser.Game({type:Phaser.AUTO,width:960,height:540,parent:'app',pixelArt:true,backgroundColor:'#1d2833',physics:{default:'arcade',arcade:{gravity:{y:1100},debug:false}},scene:[LevelSelectScene,WorldMapScene,VillageScene,PythonPeaksScene,DataDocksScene],scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},render:{antialias:false,roundPixels:true}})
