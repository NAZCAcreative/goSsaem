const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { plazaStudents } = require('./helpers/campus-fixture.cjs');
const { origin, signIn, enter, walkWithCamera } = require('./helpers/plaza-browser.cjs');
const { peer, own, connection, option } = require('./helpers/plaza-social.cjs');

const editPath = '/student/profile/edit#profile-flag';
const output = path.join(__dirname, '../.tmp/profile-flags-qa');
const owner = plazaStudents[2], friend = plazaStudents[1];

async function edit(page) {
  await page.goto(origin + editPath);
  const picker = page.locator('#profile-flag');
  await picker.waitFor();
  return picker;
}

async function selectMode(picker, mode) {
  const input = picker.locator('input[value="' + mode + '"]');
  await input.locator('..').click();
  assert.ok(await input.isChecked());
}

async function save(page) {
  await page.getByRole('button', { name: '저장하기', exact: true }).click();
  await page.waitForURL('**/student/profile');
}

async function verifyFlag(holder, value, characterName) {
  const badge = holder.locator('[data-profile-flag]');
  if (value === 'hidden') {
    await badge.waitFor({ state: 'detached' });
    if (characterName) assert.equal((await holder.innerText()).trim(), characterName);
    else assert.ok(!(await holder.innerText()).includes('일본'));
    return;
  }
  await holder.locator('[data-profile-flag="' + value + '"]').waitFor({ state: 'visible', timeout: 20000 });
  if (characterName) {
    assert.equal((await holder.innerText()).trim(), characterName);
    const flagBox = await badge.boundingBox();
    const nameBox = await holder.getByText(characterName, { exact: true }).boundingBox();
    assert.ok(flagBox.x + flagBox.width <= nameBox.x, 'Character flag must precede the nickname');
  }
  if (value === 'school') {
    assert.equal(await badge.innerText(), '');
    assert.equal(await badge.getByRole('img', { name: '고쌤 국기' }).count(), 1);
  } else {
    assert.equal(await badge.innerText(), characterName ? '' : '일본');
    const flag = badge.getByRole('img');
    const image = await flag.evaluate(el => getComputedStyle(el).backgroundImage);
    assert.match(image, /jp\.[\da-f]+\.svg/i);
    const bounds = await flag.boundingBox();
    assert.ok(bounds.width >= 18 && bounds.height >= 13, 'Flag must be legible at the default zoom');
    if (!characterName) assert.ok(await badge.evaluate(el => el.lastElementChild.scrollWidth <= el.lastElementChild.clientWidth + 1),
      'The country name should fit next to the flag');
  }
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  const report = { browserErrors: [] };
  let desktop, editor, originalMode, originalCountry, originalHat, hatChanged = false;
  try {
    desktop = await signIn(browser, owner.name, owner.email, false, report);
    await desktop.locator('[data-school-sidebar] a[href="/account"]').click();
    const card = desktop.getByRole('region', { name: '내 아바타' });
    await card.locator('[data-composite="ready"]').waitFor();
    const equipped = await card.locator('[data-avatar-sprite]').getAttribute('data-avatar-look');
    await card.screenshot({ path: path.join(output,'settings.png') });
    await card.getByRole('link', { name: '옷장 열기' }).click();
    await desktop.waitForURL('**/student/profile/avatar');
    const fitting = desktop.locator('main').filter({ has: desktop.locator('[data-avatar-preview]') });
    const studio = fitting.locator('[data-avatar-preview] [data-composite="ready"]');
    await studio.waitFor();
    await fitting.getByRole('heading', { name: '내 아바타' }).waitFor();
    await fitting.getByText(owner.name, { exact: true }).waitFor();
    assert.equal(await studio.getAttribute('data-avatar-look'), equipped);
    await fitting.screenshot({ path: path.join(output, 'wardrobe.png') });
    originalHat = await studio.getAttribute('data-avatar-hat');
    const newHat = originalHat === 'none' ? 'olive' : 'none';
    await option(fitting, 'hat', newHat).click();
    await fitting.getByRole('button', { name: '저장하고 입기' }).click();
    await desktop.waitForURL('**/account');
    hatChanged = true;
    await card.locator('[data-avatar-hat="'+newHat+'"][data-composite="ready"]').waitFor();
    await desktop.goto(origin+'/student/campus/plaza?wardrobe=1');
    const dialog = desktop.getByRole('dialog', { name: '내 아바타' });
    await dialog.locator('[data-avatar-preview] [data-avatar-hat="'+newHat+'"][data-composite="ready"]').waitFor();
    await option(dialog,'hat',originalHat).click();
    await dialog.locator('[data-avatar-save]').click();
    await dialog.waitFor({state:'hidden'});
    hatChanged = false;
    await connection(desktop, 'online');
    const mobile = await signIn(browser, friend.name, friend.email, true, report);
    await enter(mobile);
    await connection(mobile, 'online');
    await walkWithCamera(mobile,{ x: 795, y: 860 },true);
    const theirs = peer(mobile, owner).locator('[data-plaza-name-tag]');
    const mine = own(desktop).locator('[data-plaza-name-tag]');
    await theirs.waitFor();

    editor = await desktop.context().newPage();
    editor.on('pageerror', error => report.browserErrors.push({ error: error.message }));
    await editor.goto(origin+'/account');
    await editor.getByRole('region',{ name:'내 아바타' }).locator('[data-avatar-hat="'+originalHat+'"][data-composite="ready"]').waitFor();
    let picker = await edit(editor);
    originalMode = await picker.locator('input:checked').inputValue();
    await selectMode(picker, 'country');
    const countrySelect = picker.getByRole('combobox', { name: '국가·지역' });
    originalCountry = await countrySelect.inputValue();
    assert.equal(await countrySelect.locator('option').count(), 250);
    await countrySelect.selectOption('JP');
    await picker.screenshot({ path: path.join(output,'profile-country.png') });
    await save(editor);
    await verifyFlag(editor.locator('main h2').filter({hasText:owner.name}).first(), 'JP');
    await verifyFlag(mine, 'JP', owner.name);
    await verifyFlag(theirs, 'JP', owner.name);
    const roster = desktop.locator('[data-roster-member="' + owner.id + '"]:visible').first();
    await verifyFlag(roster, 'JP');
    await desktop.getByRole('region', { name: '광장 지도' }).screenshot({ path: path.join(output,'plaza-country.png') });
    await theirs.screenshot({ path: path.join(output,'mobile-name.png') });

    for (const mode of ['school', 'hidden']) {
      picker = await edit(editor);
      await selectMode(picker, mode);
      await save(editor);
      await verifyFlag(theirs, mode, owner.name);
      await verifyFlag(mine, mode, owner.name);
      await verifyFlag(roster, mode);
    }
    await editor.reload();
    await verifyFlag(editor.locator('main h2').filter({hasText:owner.name}).first(), 'hidden');
    picker = await edit(editor);
    assert.equal(await picker.locator('input:checked').inputValue(), 'hidden');
    await selectMode(picker, 'country');
    assert.equal(await picker.locator('select').inputValue(), 'JP');
    await mobile.goto(origin + '/account');
    await mobile.getByRole('region', { name: '내 아바타' }).getByRole('link', { name: '옷장 열기' }).tap();
    const mobileWardrobe = mobile.locator('main').filter({ has: mobile.locator('[data-avatar-preview]') });
    await mobileWardrobe.locator('[data-avatar-preview] [data-composite="ready"]').waitFor();
    await mobileWardrobe.getByRole('heading', { name: '내 아바타' }).waitFor();
    await mobileWardrobe.getByText(friend.name, { exact: true }).waitFor();
    const mobileMenu = mobile.getByRole('navigation', { name: /모바일 하단 메뉴|Mobile navigation/ });
    assert.ok(await mobileMenu.locator('svg').count() > 0);
    await mobileWardrobe.getByRole('button', { name: '얼굴 확대' }).tap();
    await mobileWardrobe.locator('[data-detail="face"]').waitFor();
    await mobileWardrobe.getByRole('button', { name: '전신 보기' }).tap();
    await mobileWardrobe.screenshot({ path: path.join(output, 'mobile-wardrobe.png') });
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    assert.deepEqual(report.browserErrors, []);
    console.log('Settings opens the saved 3D outfit. JP, the knot-only school flag and hidden sync between desktop and a touch phone. Private country retained.');
  } finally {
    try {
      if (editor && originalMode && originalCountry !== undefined) {
        const picker = await edit(editor);
        await selectMode(picker, 'country');
        await picker.locator('select').selectOption(originalCountry);
        await selectMode(picker, originalMode);
        await save(editor);
      }
      if (hatChanged && desktop) {
        await desktop.goto(origin+'/student/profile/avatar');
        const main = desktop.locator('main').filter({has:desktop.locator('[data-avatar-preview]')});
        await option(main,'hat',originalHat).click();
        await main.locator('[data-avatar-save]').click();
        await desktop.waitForURL('**/account');
      }
    } finally { await browser.close(); }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
