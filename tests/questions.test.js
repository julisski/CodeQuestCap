import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEVELS } from '../src/data/levels.js'
import { QUESTIONS } from '../src/data/questions.js'
import { ChallengeManager } from '../src/systems/ChallengeManager.js'

test('each monster, bonus and cave has a distinct question with targeted feedback', () => {
  const ids = ['cave']
  for (const { id, enemyXs } of LEVELS) {
    ids.push(id + ':bonus', ...enemyXs.map((_, i) => id + ':monster:' + i))
  }
  const prompts = new Set()
  for (const id of ids) {
    const { prompt, snippet, answer, wrong } = QUESTIONS[id]
    prompts.add(prompt)
    assert.ok(snippet && answer)
    assert.equal(new Set([answer, ...Object.keys(wrong)]).size, 3)
    assert.equal(new Set(Object.values(wrong)).size, 2)
    for (const feedback of Object.values(wrong)) assert.ok(feedback)
  }
  assert.equal(prompts.size, ids.length)
})

test('all three answer positions work and each wrong choice explains the specific mistake', () => {
  for (const [id, { answer, wrong }] of Object.entries(QUESTIONS)) {
    if (!answer) continue
    const positions = new Set()
    for (const n of [0, 0.4, 0.99]) {
      const quiz = new ChallengeManager(id, () => n)
      const correctIndex = quiz.choices.indexOf(answer)
      positions.add(correctIndex)
      for (const [choice, feedback] of Object.entries(wrong)) {
        assert.deepEqual(quiz.choose(quiz.choices.indexOf(choice)), { feedback })
      }
      assert.deepEqual(quiz.choose(correctIndex), { solved: true })
    }
    assert.equal(positions.size, 3)
  }
})

test('each final needs all lines in order and can be retried after a mistake', () => {
  for (const { id } of LEVELS) {
    const quiz = new ChallengeManager(id + ':final', () => 0.99)
    const { lines, hint } = quiz.question
    assert.ok(hint)
    assert.equal(new Set(lines).size, 3)
    assert.notDeepEqual(quiz.choices, lines)
    assert.deepEqual(quiz.choose(0), {})
    assert.deepEqual(quiz.choose(0), {})
    assert.equal(quiz.selected.length, 1)
    quiz.undo()
    assert.deepEqual(quiz.selected, [])
    quiz.choose(0)
    quiz.choose(1)
    assert.deepEqual(quiz.choose(2), { feedback: hint })
    assert.deepEqual(quiz.selected, [])
    const result = lines.map((line) => quiz.choose(quiz.choices.indexOf(line)))
    assert.deepEqual(result, [{}, {}, { solved: true }])
  }
})
