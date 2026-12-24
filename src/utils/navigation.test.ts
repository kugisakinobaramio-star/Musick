import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOTTOM_NAV_TAB_IDS,
  getActiveBottomNavTab,
  getBottomNavTabStates,
  getCurrentNavEntry,
  INITIAL_NAV_STATE,
  pushNavEntry,
  shouldShowMobileMiniPlayer,
  stepNavBack,
  stepNavForward,
} from './navigation';

test('re-tapping Home or logo never increments index out of bounds or traps navigation', () => {
  let state = INITIAL_NAV_STATE;

  // Tap Home / Logo repeatedly while already on Home
  for (let i = 0; i < 6; i += 1) {
    const res = pushNavEntry(state, { view: 'home', collection: null, artist: null });
    state = res.state;
    assert.equal(res.changed, false);
    assert.equal(state.index, 0);
    assert.equal(state.entries.length, 1);
    assert.equal(getCurrentNavEntry(state).view, 'home');
  }

  // Must still be able to navigate immediately to Discover, Search, Library, Profile
  const toDiscover = pushNavEntry(state, { view: 'discover', collection: null, artist: null });
  state = toDiscover.state;
  assert.equal(toDiscover.changed, true);
  assert.equal(state.index, 1);
  assert.equal(getCurrentNavEntry(state).view, 'discover');

  const toSearch = pushNavEntry(state, { view: 'search', collection: null, artist: null });
  state = toSearch.state;
  assert.equal(state.index, 2);
  assert.equal(getCurrentNavEntry(state).view, 'search');

  // Back & Forward remain strictly bounded
  state = stepNavBack(state);
  assert.equal(getCurrentNavEntry(state).view, 'discover');
  state = stepNavBack(state);
  assert.equal(getCurrentNavEntry(state).view, 'home');
  state = stepNavBack(state);
  assert.equal(state.index, 0);
  state = stepNavForward(state);
  assert.equal(getCurrentNavEntry(state).view, 'discover');
});

test('getActiveBottomNavTab and getBottomNavTabStates enforce strictly one active tab for every view', () => {
  assert.equal(getActiveBottomNavTab('home'), 'home');
  assert.equal(getActiveBottomNavTab('lyrics'), 'home');
  assert.equal(getActiveBottomNavTab('discover'), 'discover');
  assert.equal(getActiveBottomNavTab('search'), 'search');
  assert.equal(getActiveBottomNavTab('library'), 'library');
  assert.equal(getActiveBottomNavTab('collection'), 'library');
  assert.equal(getActiveBottomNavTab('artist'), 'library');
  assert.equal(getActiveBottomNavTab('downloads'), 'library');
  assert.equal(getActiveBottomNavTab('profile'), 'profile');
  assert.equal(getActiveBottomNavTab('settings'), 'profile');
  assert.equal(getActiveBottomNavTab('personalise'), 'profile');

  const views = [
    'home',
    'discover',
    'search',
    'library',
    'collection',
    'artist',
    'downloads',
    'lyrics',
    'profile',
    'settings',
    'personalise',
  ] as const;

  for (const view of views) {
    const states = getBottomNavTabStates(view);
    const activeTabs = BOTTOM_NAV_TAB_IDS.filter((tab) => states[tab]);
    assert.deepEqual(activeTabs, [getActiveBottomNavTab(view)], `Expected strictly 1 active tab for "${view}"`);
  }

  // Specifically guard against Home + Discover both showing active at the same time
  const homeStates = getBottomNavTabStates('home');
  assert.equal(homeStates.home, true);
  assert.equal(homeStates.discover, false);
});

test('shouldShowMobileMiniPlayer hides bar on empty state and shows when track or queue exists', () => {
  assert.equal(shouldShowMobileMiniPlayer(null, 0), false);
  assert.equal(shouldShowMobileMiniPlayer(undefined, 0), false);
  assert.equal(shouldShowMobileMiniPlayer({ id: 'track-1' }, 0), true);
  assert.equal(shouldShowMobileMiniPlayer(null, 2), true);
});
