import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeEmbedUrl,
  channelIdToShortsPlaylistId,
  extractYouTubeVideoId,
  findYouTubeShortsUrlsInText,
  parseIsoDurationSeconds,
  parseYouTubeAtomFeed,
  parseYouTubeShortsHtml,
  validateYouTubeHandle,
} from './youtubeShorts';

test('youtubeShorts pure utilities', async (t) => {
  await t.test('extracts video IDs from shorts, watch, share, and embed URLs while rejecting unsafe inputs', () => {
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/4URxYUR3zus'), '4URxYUR3zus');
    assert.equal(extractYouTubeVideoId('https://m.youtube.com/shorts/HgJXvb7utnM?feature=share'), 'HgJXvb7utnM');
    assert.equal(extractYouTubeVideoId('https://youtu.be/sMpr91Mbr6o?t=12'), 'sMpr91Mbr6o');
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=_TS9oWGDbcM'), '_TS9oWGDbcM');
    assert.equal(extractYouTubeVideoId('69ABhVDHOMk'), '69ABhVDHOMk');
    assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);
    assert.equal(extractYouTubeVideoId('https://evil.example.com/shorts/4URxYUR3zus'), null);
  });

  await t.test('converts UC channel IDs into UUSH Shorts playlist IDs', () => {
    assert.equal(
      channelIdToShortsPlaylistId('UCvC4D8onUfXzvjTOM-dBfEA'),
      'UUSHvC4D8onUfXzvjTOM-dBfEA',
    );
    assert.equal(channelIdToShortsPlaylistId('bad-channel-id'), null);
  });

  await t.test('validates YouTube handles and rejects external URLs', () => {
    assert.equal(validateYouTubeHandle('@marvel'), 'marvel');
    assert.equal(validateYouTubeHandle('IGN'), 'IGN');
    assert.equal(validateYouTubeHandle('https://www.youtube.com/@mkbhd/shorts'), 'mkbhd');
    assert.equal(validateYouTubeHandle('https://127.0.0.1/@test'), null);
  });

  await t.test('parses YouTube Atom XML feed entries and decodes entities cleanly', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
        <entry>
          <yt:videoId>4URxYUR3zus</yt:videoId>
          <title>Doom &amp; Avengers &#39;Live&#39;</title>
          <author><name>Marvel Entertainment</name></author>
          <published>2026-03-26T12:00:00+00:00</published>
        </entry>
        <entry>
          <yt:videoId>invalid</yt:videoId>
          <title>Should be skipped</title>
        </entry>
      </feed>`;

    const parsed = parseYouTubeAtomFeed(sampleXml);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].videoId, '4URxYUR3zus');
    assert.equal(parsed[0].title, "Doom & Avengers 'Live'");
    assert.equal(parsed[0].author, 'Marvel Entertainment');
    assert.equal(
      buildYouTubeEmbedUrl(parsed[0].videoId, { autoplay: true, muted: true }),
      'https://www.youtube.com/embed/4URxYUR3zus?autoplay=1&mute=1&loop=1&playlist=4URxYUR3zus&playsinline=1&rel=0&modestbranding=1',
    );
  });

  await t.test('parses YouTube Shorts HTML ytInitialData payload with titles and creator name', () => {
    const payload = {
      metadata: { channelMetadataRenderer: { title: 'NASA' } },
      contents: {
        twoColumnBrowseResultsRenderer: {
          tabs: [
            {
              tabRenderer: {
                selected: true,
                content: {
                  richGridRenderer: {
                    contents: [
                      {
                        richItemRenderer: {
                          content: {
                            shortsLockupViewModel: {
                              onTap: {
                                innertubeCommand: {
                                  reelWatchEndpoint: { videoId: 'fFvboj0GvuI' },
                                },
                              },
                              overlayMetadata: {
                                primaryText: { content: 'The Artemis II Crew is Coming Home' },
                              },
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    };
    const html = `<html><script>var ytInitialData = ${JSON.stringify(payload)};</script></html>`;
    const parsed = parseYouTubeShortsHtml(html, 'Fallback', 'space', 'Space');
    assert.equal(parsed.channelName, 'NASA');
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].videoId, 'fFvboj0GvuI');
    assert.equal(parsed.items[0].title, 'The Artemis II Crew is Coming Home');
    assert.equal(parsed.items[0].category, 'space');
  });

  await t.test('finds unique YouTube Shorts URLs inside chat message text', () => {
    const found = findYouTubeShortsUrlsInText(
      'Check out https://www.youtube.com/shorts/4URxYUR3zus and https://youtu.be/HgJXvb7utnM!',
    );
    assert.deepEqual(
      found.map((f) => f.videoId),
      ['4URxYUR3zus', 'HgJXvb7utnM'],
    );
  });

  await t.test('parses ISO 8601 video durations into seconds', () => {
    assert.equal(parseIsoDurationSeconds('PT58S'), 58);
    assert.equal(parseIsoDurationSeconds('PT1M30S'), 90);
    assert.equal(parseIsoDurationSeconds('PT1H2M3S'), 3723);
    assert.equal(parseIsoDurationSeconds('invalid'), null);
  });
});
