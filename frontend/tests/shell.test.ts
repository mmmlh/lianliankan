import { describe, expect, it } from 'vitest';

describe('frontend test shell', () => {
  it('loads the frontend test environment', () => {
    expect(document).toBeDefined();
  });
});
