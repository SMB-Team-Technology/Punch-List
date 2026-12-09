import { expect, test } from 'bun:test';
import { announce, announcement } from './announce';

test('two announcements in the same tick are both read, not the last one alone', async () => {
  // The queue is module state: let a toast an earlier file left queued be read first.
  await Bun.sleep(60);
  announce('Claude resolved a comment: Fixed it');
  announce('Ada mentioned you');
  await Bun.sleep(60);
  expect(announcement.value).toBe('Claude resolved a comment: Fixed it. Ada mentioned you');
});
