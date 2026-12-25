import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeEq,
  normalizeOpenTarget,
  parseAssistantUrl,
  parseVoiceQuery,
} from './assistantLinks';

test('parses musickk:// custom scheme deep links', () => {
  assert.deepEqual(parseAssistantUrl('musickk://play/liked'), {
    type: 'play_liked',
    shuffle: undefined,
  });
  assert.deepEqual(parseAssistantUrl('musickk://play/liked?shuffle=1'), {
    type: 'play_liked',
    shuffle: true,
  });
  assert.deepEqual(parseAssistantUrl('musickk://play/recent'), {
    type: 'play_recent',
    shuffle: undefined,
  });
  assert.deepEqual(parseAssistantUrl('musickk://play/playlist?name=Daily%20Mix%201'), {
    type: 'play_playlist',
    name: 'Daily Mix 1',
    shuffle: undefined,
  });
  assert.deepEqual(parseAssistantUrl('musickk://play/artist?name=Arijit%20Singh'), {
    type: 'play_artist',
    name: 'Arijit Singh',
    shuffle: undefined,
  });
  assert.deepEqual(parseAssistantUrl('musickk://open/lyrics'), {
    type: 'open',
    target: 'lyrics',
    query: undefined,
  });
  assert.deepEqual(parseAssistantUrl('musickk://control/next'), {
    type: 'control',
    command: 'next',
  });
  assert.deepEqual(parseAssistantUrl('musickk://eq/bass'), {
    type: 'eq',
    preset: 'bass',
  });
  assert.deepEqual(parseAssistantUrl('musickk://sleep/30'), {
    type: 'sleep',
    minutes: 30,
  });
  assert.deepEqual(parseAssistantUrl('musickk://sleep/off'), {
    type: 'sleep',
    minutes: null,
  });
});

test('parses web URL query params for PWA shortcuts and routines', () => {
  assert.deepEqual(parseAssistantUrl('https://musickk.app/?action=play_liked'), {
    type: 'play_liked',
    shuffle: undefined,
  });
  assert.deepEqual(parseAssistantUrl('https://musickk.app/?action=play&q=Kesariya'), {
    type: 'play_query',
    query: 'Kesariya',
    shuffle: undefined,
  });
  assert.deepEqual(parseAssistantUrl('https://musickk.app/?action=open&target=downloads'), {
    type: 'open',
    target: 'downloads',
    query: undefined,
  });
  assert.deepEqual(parseAssistantUrl('https://musickk.app/?action=sleep&minutes=45'), {
    type: 'sleep',
    minutes: 45,
  });
  assert.equal(parseAssistantUrl('https://musickk.app/'), null);
});

test('parses natural Google Assistant / Gemini voice phrases locally', () => {
  assert.deepEqual(parseVoiceQuery('play my liked songs on MusicKK'), {
    type: 'play_liked',
    shuffle: undefined,
  });
  assert.deepEqual(parseVoiceQuery('Hey Google, shuffle my liked songs on MusicKK'), {
    type: 'play_liked',
    shuffle: true,
  });
  assert.deepEqual(parseVoiceQuery('play my Daily Mix 1 playlist on MusicKK'), {
    type: 'play_playlist',
    name: 'Daily Mix 1',
    shuffle: undefined,
  });
  assert.deepEqual(parseVoiceQuery('play songs by Arijit Singh on MusicKK'), {
    type: 'play_artist',
    name: 'Arijit Singh',
    shuffle: undefined,
  });
  assert.deepEqual(parseVoiceQuery('open lyrics on MusicKK'), {
    type: 'open',
    target: 'lyrics',
  });
  assert.deepEqual(parseVoiceQuery('open downloads'), {
    type: 'open',
    target: 'downloads',
  });
  assert.deepEqual(parseVoiceQuery('pause music'), {
    type: 'control',
    command: 'pause',
  });
  assert.deepEqual(parseVoiceQuery('next song'), {
    type: 'control',
    command: 'next',
  });
  assert.deepEqual(parseVoiceQuery('turn on bass boost'), {
    type: 'eq',
    preset: 'bass',
  });
  assert.deepEqual(parseVoiceQuery('set sleep timer 25 minutes'), {
    type: 'sleep',
    minutes: 25,
  });
  assert.deepEqual(parseVoiceQuery('play Kesariya on MusicKK'), {
    type: 'play_query',
    query: 'Kesariya',
    shuffle: undefined,
  });
  assert.equal(normalizeOpenTarget('liked songs'), 'liked');
  assert.equal(normalizeEq('late night'), 'latenight');
});
