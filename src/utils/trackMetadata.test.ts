import assert from 'node:assert/strict';
import test from 'node:test';
import { formatTrackArtist, formatTrackTitle, getDisplayTrackMeta } from './trackMetadata';

test('formatTrackTitle strips leading numbers, underscores, extensions, and bitrate tags', () => {
  assert.equal(formatTrackTitle('01_Kesariya_320Kbps.mp3'), 'Kesariya');
  assert.equal(formatTrackTitle('02 - Tum_Hi_Ho (128 Kbps) - PagalWorld.com'), 'Tum Hi Ho');
  assert.equal(formatTrackTitle('12.Blinding_Lights_HQ_FLAC.flac'), 'Blinding Lights');
});

test('formatTrackTitle removes redundant official/video/from parentheticals and duplicate tags', () => {
  assert.equal(
    formatTrackTitle('Aimer - Night Sky (Official Video) [Lyrics] (Official Video)'),
    'Aimer - Night Sky'
  );
  assert.equal(
    formatTrackTitle('Apna Bana Le (From "Bhediya") - T-Series - Full Song - 320Kbps'),
    'Apna Bana Le'
  );
  assert.equal(
    formatTrackTitle('Heat Waves (Slowed + Reverb) (Official Audio)'),
    'Heat Waves (Slowed + Reverb)'
  );
});

test('formatTrackTitle preserves Hindi and Japanese Unicode titles', () => {
  assert.equal(formatTrackTitle('03_夜に駆ける (Official Video)'), '夜に駆ける');
  assert.equal(formatTrackTitle('तुम_ही_हो [Full Audio]'), 'तुम ही हो');
});

test('formatTrackArtist cleans duplicate credits, underscores, and channel suffixes', () => {
  assert.equal(
    formatTrackArtist('Arijit_Singh, Arijit Singh, Sony Music India, Amitabh Bhattacharya'),
    'Arijit Singh, Amitabh Bhattacharya'
  );
  assert.equal(formatTrackArtist('YOASOBI - Topic'), 'YOASOBI');
  assert.equal(formatTrackArtist(''), 'Unknown Artist');
});

test('getDisplayTrackMeta preserves original objects untouched', () => {
  const track = {
    id: 'raw-01',
    name: '01_Unravel_320Kbps (Official Video)',
    artist: 'TK_from_Ling_tosite_sigure, T-Series',
    albumName: '01_Tokyo_Ghoul_OST (Full Album)',
  };
  const meta = getDisplayTrackMeta(track);
  assert.equal(meta.title, 'Unravel');
  assert.equal(meta.artist, 'TK from Ling tosite sigure');
  assert.equal(track.name, '01_Unravel_320Kbps (Official Video)');
  assert.equal(track.id, 'raw-01');
});

test('formatTrackTitle cleans real-world uploader titles, sessions, ALL-CAPS prefixes, and cast dumps', () => {
  assert.equal(
    formatTrackTitle('Arz Kiya Hai - Coke Studio Bharat', 'Anuv Jain'),
    'Arz Kiya Hai'
  );
  assert.equal(
    formatTrackTitle('DILJIT DOSANJH Aar Nanak Paar Nanak Gurmoh', 'Diljit Dosanjh, Gurmoh'),
    'Aar Nanak Paar Nanak'
  );
  assert.equal(
    formatTrackTitle('ARIJIT SINGH VERSION Bekhayali Kabir Singh Shahid K,Kiara A San', 'Arijit Singh', 'Kabir Singh'),
    'Bekhayali (Arijit Singh Version)'
  );
  assert.equal(
    formatTrackTitle('Teri Ni Kararan Eclipsa Audio', 'Eclipsa Audio'),
    'Teri Ni Kararan'
  );
  // Even without artist/album context, noisy prefixes/cast/audio suffixes are stripped cleanly
  assert.equal(
    formatTrackTitle('Teri Ni Kararan Eclipsa Audio'),
    'Teri Ni Kararan'
  );
  assert.equal(
    formatTrackTitle('DILJIT DOSANJH Aar Nanak Paar Nanak'),
    'Aar Nanak Paar Nanak'
  );
  assert.equal(
    formatTrackTitle(
      'chhaila_shreya_ghoshal_x_sunidhi_chauhan_salim_sulaiman_shraddha_pandit_bhoomi_2024_mp3_71913',
      'bravux'
    ),
    'Chhaila'
  );
  assert.equal(
    formatTrackTitle(
      'chhaila shreya ghoshal x sunidhi chauhan salim sulaiman shraddha pandit bhoomi 2024 mp3 71913',
      'bravux'
    ),
    'Chhaila'
  );
  assert.equal(
    formatTrackTitle(
      'Apna Bana Le - Bhediya Varun Dhawan, Kriti Sanon Sachin-Jigar, Arijit Singh, Amitabh Bhattacharya',
      'Arijit Singh, Sachin-Jigar'
    ),
    'Apna Bana Le'
  );
  assert.equal(
    formatTrackTitle(
      'Arijit_Singh___Lambiyaan_Si_Judaiyaan__Full_Song___Raabta___Sushant_Rajput,_Krit',
      'Ropon'
    ),
    'Lambiyaan Si Judaiyaan'
  );
  assert.equal(
    formatTrackTitle(
      'Guli_Mata_-_Saad_Lamjarred___Shreya_Ghoshal___Jennifer_Winget___Anshul_Garg(256k)',
      'Hashmat ullah'
    ),
    'Guli Mata'
  );
  assert.equal(
    formatTrackTitle('03. Panga - Mika Singh & Shreya Ghoshal-(BDmuzik24.Com)', 'Tomi123'),
    'Panga'
  );
  assert.equal(
    formatTrackTitle('Diljit Dosanjh - Balle Jatta', 'Harshit Mittal'),
    'Balle Jatta'
  );
  assert.equal(
    formatTrackTitle('Diljit Dosanjh, Intense, Chani Nattan - Unforgettable', 'Harshit Mittal'),
    'Unforgettable'
  );
  assert.equal(
    formatTrackTitle('SONIYE - Shreya Ghoshal и Сукхвиндер Сингх', 'Sabir Ahmed'),
    'SONIYE'
  );
  assert.equal(
    formatTrackTitle(
      'Popular (From The Idol Vol. 1 (Music from the HBO Original Series))',
      'The Weeknd, Madonna, Playboi Carti'
    ),
    'Popular'
  );
  assert.equal(
    formatTrackTitle('daehan (대한) x w/u - right there (released through BTS)', 'w/u'),
    'right there'
  );
  assert.equal(
    formatTrackTitle(
      'DILJIT DOSANJH _ Aar Nanak Paar Nanak (Full Video) Gurmoh _ Ishtar Punjabi _ Punjabi Songs',
      'Diljit Dosanjh, Gurmoh'
    ),
    'Aar Nanak Paar Nanak'
  );
  assert.equal(
    formatTrackTitle(
      'ARIJIT_SINGH_VERSION__Bekhayali_(LYRICAL)___Kabir_Singh___Shahid_K,Kiara_A___San (1)',
      'Arijit Singh'
    ),
    'Bekhayali (Arijit Singh Version)'
  );
});
