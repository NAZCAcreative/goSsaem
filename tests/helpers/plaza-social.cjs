const assert = require('node:assert/strict');
const { playerSelector } = require('./plaza-browser.cjs');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const own = page => page.locator(playerSelector);
const peer = (page, user) => page.locator('[data-plaza-peer="' + user.id + '"]');
const input = page => page.locator('[data-chat-input]:visible').first();

async function until(check, label, timeout = 12000) {
  const start = Date.now();
  do {
    const value = await check();
    if (value) return value;
    await pause(85);
  } while (Date.now() - start < timeout);
  throw new Error('Timed out waiting for ' + label);
}

async function connection(page, state, timeout = 15000) {
  await page.locator('[data-connection="' + state + '"]').first().waitFor({ state: 'attached', timeout });
}

async function countStudents(page, total) {
  await page.locator('[data-roster-count="' + total + '"]').first().waitFor({ state: 'attached', timeout: 18000 });
  await until(async () => await page.locator('[data-plaza-peer]:not([data-plaza-peer^="npc-"])').count() === total - 1, 'unique rendered student peers ' + total);
}

async function wardrobe(page) {
  await page.getByRole('button', { name: /내 아바타|My avatar/i }).first().click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('[data-avatar-preview]') });
  await dialog.waitFor();
  return dialog;
}

function option(dialog, part, value) {
  return dialog.locator('[data-avatar-part="' + part + '"] [data-avatar-value="' + value + '"]');
}

async function selections(dialog) {
  return dialog.locator('[data-avatar-part]').evaluateAll(parts => Object.fromEntries(parts.map(part => {
    const active = part.querySelector('[data-avatar-value][aria-pressed=true], [data-avatar-value][aria-checked=true], input[data-avatar-value]:checked');
    return [part.dataset.avatarPart, active?.dataset.avatarValue];
  })));
}

async function choose(dialog, look) {
  for (const [part, value] of Object.entries(look)) {
    await option(dialog, part, value).click();
  }
}

async function save(dialog) {
  await dialog.locator('[data-avatar-save]').click();
  await dialog.waitFor({ state: 'hidden' });
}

async function openChat(page) {
  if (!await input(page).isVisible()) await page.locator('[data-open-chat]:visible').first().tap();
  await input(page).waitFor();
}

async function closeChat(page) {
  const dialog = page.getByRole('dialog').filter({ has: page.locator('[data-chat-input]') });
  const close = dialog.getByRole('button', { name: /닫기|close/i }).first();
  if (await close.isVisible()) await close.tap();
  else await page.getByRole('button', { name: /채팅 닫기|close chat|패널 닫기/i }).first().tap();
  await input(page).waitFor({ state: 'hidden' });
}

const rows = page => page.locator('[data-chat-message]:visible');
async function currentIds(page) {
  return rows(page).evaluateAll(nodes => nodes.map(node => node.dataset.chatMessage));
}

async function newMessage(page, text, previousIds) {
  return until(async () => {
    const ids = await rows(page).filter({ hasText: text }).evaluateAll(nodes => nodes.map(node => node.dataset.chatMessage));
    const fresh = ids.filter(id => !previousIds.includes(id));
    if (!fresh.length) return false;
    assert.equal(fresh.length, 1, 'User saw duplicate rows for ' + text);
    return fresh[0];
  }, 'one new visible chat row for ' + text);
}

async function oneRow(page, id) {
  assert.equal(await page.locator('[data-chat-message="' + id + '"]:visible').count(), 1, 'Chat history must retain exactly one copy per message ID');
}

async function send(page, text) {
  await input(page).fill(text);
  await input(page).press('Enter');
}

async function leave(page) {
  await page.getByRole('link', { name: /학생 홈으로 돌아가기|Return to student home/i }).click();
  await page.waitForURL('**/student/dashboard');
}

module.exports = {
  own, peer, input, pause, until, connection, countStudents, wardrobe, option, selections, choose, save,
  openChat, closeChat, rows, currentIds, newMessage, oneRow, send, leave,
};
