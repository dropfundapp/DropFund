import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { CAMPAIGN_CATEGORIES, getCategoryFromSearch, isCampaignCategory, matchesCampaignFilters } from '../src/lib/campaignCategories.ts';

const handlerCode = ts.transpileModule(
  readFileSync(new URL('../api/campaigns.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;

function createHandler() {
  const writes = [];
  const sql = async (strings, ...values) => {
    if (strings.join('').startsWith('insert into campaigns')) {
      writes.push({ query: strings.join('?'), values });
      return [{ id: 'created-campaign' }];
    }
    return [];
  };
  const modules = {
    './_lib/db.js': { getDatabase: () => sql },
    './_lib/auth.js': {
      requireWalletWithUser: async () => ({ privyDid: 'test-user', user: {} }),
      getLinkedXAccount: () => null,
    },
    './_lib/identity.js': { ensureUser: async () => {} },
    '../src/lib/campaignCategories.js': { isCampaignCategory },
  };
  const exports = {};
  vm.runInNewContext(handlerCode, {
    exports, Response, crypto, console,
    require(name) {
      assert.ok(Object.hasOwn(modules, name), `Unexpected import: ${name}`);
      return modules[name];
    },
  });
  return { handler: exports.default, writes };
}

function createRequest(category) {
  return {
    method: 'POST',
    headers: {},
    body: {
      title: 'Help our community',
      description: 'Support a local project.',
      creatorWalletAddress: '11111111111111111111111111111111',
      goal: '100000000',
      duration: 30,
      imageUrl: 'https://res.cloudinary.com/test/image.webp',
      thumbnailUrl: 'https://res.cloudinary.com/test/thumbnail.webp',
      category,
    },
  };
}

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    setHeader() { return this; },
    json(body) { this.body = body; return this; },
  };
}

test('creation saves the explicitly selected category, even when the text suggests another cause', async () => {
  const { handler, writes } = createHandler();
  for (const category of ['Medical', 'Health & Wellness', 'Personal', 'Technology', 'Other']) {
    const response = createResponse();
    await handler(createRequest(category), response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.id, 'created-campaign');
    const write = writes.at(-1);
    assert.match(write.query, /description, category, goal/);
    assert.equal(write.values[3], category);
  }
});

test('creation rejects missing, unsupported, or non-string categories without inserting a campaign', async () => {
  const { handler, writes } = createHandler();
  for (const category of [undefined, '', 'medical', 'Unknown', 'Charity', ['Medical'], { name: 'Medical' }]) {
    const response = createResponse();
    await handler(createRequest(category), response);
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error, 'Choose a valid campaign category');
  }
  assert.equal(writes.length, 0);
});

test('search recognizes selectable categories without substring collisions', () => {
  for (const category of CAMPAIGN_CATEGORIES) {
    assert.equal(getCategoryFromSearch(` ${category.toUpperCase()} `), category);
  }
  assert.equal(getCategoryFromSearch('wellness'), 'Health & Wellness');
  assert.equal(getCategoryFromSearch('living expenses'), 'Personal');
  assert.equal(getCategoryFromSearch('hospital'), 'Medical');
  assert.equal(getCategoryFromSearch('nonprofit'), 'Community');
  assert.equal(getCategoryFromSearch('environmental'), 'Environment');
  assert.equal(getCategoryFromSearch('faith fundraiser'), 'Faith');
  assert.equal(getCategoryFromSearch('chair repair'), null);
  assert.equal(getCategoryFromSearch(''), null);
});

test('category filters combine with literal text search and can be cleared', () => {
  const technology = { title: 'School software fund', category: 'Technology' };
  const education = { title: 'School supplies', category: 'Education' };
  assert.equal(matchesCampaignFilters(technology, '', 'Technology'), true);
  assert.equal(matchesCampaignFilters(education, '', 'Technology'), false);
  assert.equal(matchesCampaignFilters(technology, ' school ', 'Technology'), true);
  assert.equal(matchesCampaignFilters(technology, 'unmatched title', 'Technology'), false);
  assert.equal(matchesCampaignFilters(technology, 'school', 'all'), false);
  assert.equal(matchesCampaignFilters(education, 'school', 'all'), true);
  assert.equal(matchesCampaignFilters(education, '', 'all'), true);
  assert.equal(matchesCampaignFilters({ title: 'General fund', category: 'Other' }, '', 'Other'), true);
});
