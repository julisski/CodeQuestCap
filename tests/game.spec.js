import { test, expect } from '@playwright/test'
import { LEVELS } from '../src/data/levels.js'
import { QUESTIONS } from '../src/data/questions.js'

async function openMap(page) {
  await page.goto('/')
  await page.evaluate(async () => {
    const { game } = await import('/src/main.js')
    window.scene = () => game.scene.getScenes(true)[0]
  })
  await page.waitForFunction(() => window.scene()?.nodeObjects)
  await nextFrame(page)
}

async function nextFrame(page) {
  await page.evaluate(
    () => new Promise((resolve) => window.scene().game.events.once('postrender', () => resolve())),
  )
}

async function select(page, id) {
  const [x, y] = await page.evaluate((id) => {
    const { node } = window.scene().nodeObjects.find((o) => o.node.id === id)
    return [node.x, node.y]
  }, id)
  await page.touchscreen.tap(x, y)
  await page.waitForFunction(
    (id) => window.scene()?.currentNode?.id === id && window.scene()?.preview?.visible,
    id,
  )
  await nextFrame(page)
  await page.touchscreen.tap(680, 450)
  if (id !== 'cave')
    await page.waitForFunction(
      (id) => window.scene()?.level?.id === id && window.scene()?.phase === 'running',
      id,
    )
}

// Use real physics for collisions while skipping the travel between them.
async function place(page, x, y = 420) {
  await page.evaluate(([x, y]) => window.scene().player.body.reset(x, y), [x, y])
}

async function solve(page, id, keyboard = false) {
  const dialog = page.locator(`dialog[data-challenge="${id}"]`)
  await expect(dialog).toBeVisible()
  const question = QUESTIONS[id]
  const buttons = dialog.locator('button[data-choice]')
  const options = await buttons.locator('code').allTextContents()
  for (const answer of question.lines ?? [question.answer]) {
    const index = options.indexOf(answer)
    expect(index).toBeGreaterThanOrEqual(0)
    if (keyboard) await page.keyboard.press(String(index + 1))
    else await buttons.nth(index).tap()
  }
  await expect(dialog).toHaveCount(0)
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  page.setDefaultTimeout(6000)
  await openMap(page)
})

test('travel is guarded, Hidden Byte persists, and keyboard can return to the village', async ({
  page,
}) => {
  await page.touchscreen.tap(490, 350)
  await page.waitForFunction(() => window.scene().travelling)
  await page.keyboard.press('Enter')
  await page.touchscreen.tap(680, 450)
  await page.waitForFunction(() => window.scene()?.preview?.visible)
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await solve(page, 'cave')
  await openMap(page)
  expect(await page.evaluate(() => window.scene().progress.hiddenByte)).toBe(true)
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(() => window.scene().preview.visible)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.scene()?.level?.id === 'village')
})

test('ledges support the player and the checkpoint survives falls and reloads', async ({
  page,
}) => {
  await select(page, 'village')
  await place(page, 350, 310)
  await page.waitForFunction(() => window.scene().player.body.blocked.down)
  expect(await page.evaluate(() => window.scene().player.body.bottom)).toBeCloseTo(378)
  await place(page, 1610, 275)
  await page.waitForFunction(() => window.scene().battle.checkpoint)
  await place(page, 2170, 620)
  await page.waitForFunction(() => window.scene().player.body.blocked.down)
  expect(await page.evaluate(() => window.scene().player.x)).toBe(1610)
  await openMap(page)
  await select(page, 'village')
  expect(await page.evaluate(() => window.scene().player.x)).toBe(1610)
})

test('a failed battle cannot be bypassed by refreshing at Game Over', async ({ page }) => {
  await select(page, 'village')
  await place(page, 700)
  await solve(page, 'village:monster:0')
  await place(page, 1220)
  const wrong = page.locator('[data-choice]').filter({ hasText: '34' })
  await wrong.tap()
  await expect(page.getByRole('status')).toContainText('adds')
  for (let i = 0; i < 4; i++) await wrong.tap()
  await page.waitForFunction(() => window.scene().phase === 'result')
  await openMap(page)
  await select(page, 'village')
  expect(
    await page.evaluate(() => [window.scene().battle.lives, window.scene().battle.defeated.size]),
  ).toEqual([5, 0])
})

test('all routes require four monsters and a final, even if a bonus is solved', async ({
  page,
}) => {
  for (const level of LEVELS) {
    await select(page, level.id)
    const surfaces = await page.evaluate(() =>
      window
        .scene()
        .platforms.getChildren()
        .map((tile) => [tile.body.left, tile.y, tile.width]),
    )
    for (const ledge of level.platforms) expect(surfaces).toContainEqual(ledge)
    const [x, y] = level.blocks[0]
    await place(page, x, y + 40)
    await page.waitForFunction(() => window.scene().player.body.blocked.down)
    await page.keyboard.press('Space', { delay: 80 })
    await solve(page, level.id + ':bonus')
    await place(page, level.length - 180)
    await page.waitForFunction(() => window.scene().exitBlocked)
    for (const [index, enemyX] of level.enemyXs.entries()) {
      await place(page, enemyX)
      await solve(page, level.id + ':monster:' + index, index % 2 === 1)
    }
    await place(page, level.length - 180)
    await solve(page, level.id + ':final')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.scene()?.nodeObjects)
    await nextFrame(page)
    expect(await page.evaluate(() => window.scene().progress.masteredLevels)).toContain(level.id)
  }
})

test('when storage writes fail, a visible warning accompanies session-only unlocks', async ({
  page,
}) => {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('QuotaExceededError')
    }
  })
  await select(page, 'village')
  for (const [index, x] of LEVELS[0].enemyXs.entries()) {
    await place(page, x)
    await solve(page, 'village:monster:' + index)
  }
  await place(page, 2820)
  await solve(page, 'village:final', true)
  await nextFrame(page)
  await page.touchscreen.tap(480, 332)
  await page.waitForFunction(() => window.scene()?.nodeObjects)
  await nextFrame(page)
  expect(await page.evaluate(() => window.scene().children.getByName('saveWarning')?.visible)).toBe(
    true,
  )
  await select(page, 'peaks')
})

test('a second finger can jump while the movement control stays held', async ({ page }) => {
  await select(page, 'village')
  await page.waitForFunction(() => window.scene().player.body.blocked.down)
  const cdp = await page.context().newCDPSession(page)
  const start = (touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
  const move = { x: 158, y: 496, id: 1 }
  await start([move])
  await page.waitForFunction(() => window.scene().player.x > 100)
  await start([move, { x: 884, y: 496, id: 2 }])
  await page.waitForFunction(() => window.scene().player.y < 390)
  expect(await page.evaluate(() => window.scene().player.body.velocity.x)).toBeGreaterThan(0)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => window.scene().player.body.velocity.x === 0)
})
