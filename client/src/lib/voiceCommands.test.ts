import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { COMMANDS, normalise, parseCommand, SAFETY_PHRASES } from './voiceCommands.ts'

describe('voice command parser', () => {
  it('reads every listed phrase as its command, in English and Kiswahili', () => {
    for (const [intent, p] of Object.entries(COMMANDS)) for (const phrase of [...p.en, ...p.sw]) assert.equal(parseCommand(phrase), intent, phrase)
  })
  it('accepts the phrases the task names', () => {
    const cases: [string, string][] = [
      ['pause', 'pause'], ['sitisha', 'pause'], ['continue', 'resume'], ['resume', 'resume'], ['play', 'resume'], ['endelea', 'resume'],
      ['next', 'next'], ['inayofuata', 'next'], ['mbele', 'next'], ['repeat', 'repeat'], ['replay', 'repeat'], ['again', 'repeat'], ['rudia', 'repeat'],
      ['stop', 'stop'], ['finish', 'stop'], ['maliza', 'stop'], ['instructions', 'instructions'], ['maelekezo', 'instructions'], ['louder', 'louder'], ['quieter', 'quieter'],
    ]
    for (const [said, intent] of cases) assert.equal(parseCommand(said), intent, said)
  })
  it('tolerates case, punctuation, accents and polite filler', () => {
    assert.equal(parseCommand('  Pause.  '), 'pause')
    assert.equal(parseCommand('PAUSE!'), 'pause')
    assert.equal(parseCommand('Okay, pause please'), 'pause')
    assert.equal(parseCommand('Tafadhali, endelea.'), 'resume')
    assert.equal(parseCommand('Next step, please'), 'next')
    assert.equal(parseCommand('stop the session'), 'stop')
    assert.equal(parseCommand('Rudia tena!'), 'repeat')
    assert.equal(parseCommand('volume up'), 'louder')
    assert.equal(parseCommand('punguza sauti'), 'quieter')
    assert.equal(normalise('  Héllo,   WORLD?! '), 'hello world')
  })
  it('treats a safety phrase as safety wherever it is said', () => {
    for (const p of SAFETY_PHRASES) assert.equal(parseCommand(p), 'safety', p)
    assert.equal(parseCommand('Ow, it hurts when I do that'), 'safety')
    assert.equal(parseCommand('I have a pain in my knee'), 'safety')
    assert.equal(parseCommand('Naumia goti'), 'safety')
    assert.equal(parseCommand('Nina maumivu makali'), 'safety')
    assert.equal(parseCommand('msaada tafadhali'), 'safety')
    assert.equal(parseCommand('help!'), 'safety')
    // Safety wins over a command in the same sentence.
    assert.equal(parseCommand('continue, no wait, it hurts'), 'safety')
  })
  it('ignores talk that is not a command', () => {
    for (const said of ['', '   ', '...', 'we should stop by the shop later', 'what is next on the telly', 'I will play football tomorrow', 'this is helpful', 'painting the wall',
      'habari za asubuhi', 'nitaendelea kesho na kazi', 'the weather is nice', 'pause and then continue', 'let us finish the cooking first', 'mbele ya nyumba kuna mti'])
      assert.equal(parseCommand(said), null, said)
  })
})
