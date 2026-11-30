// Run against npm run dev:campus-local. Every route change other than a documented reload
// uses a visible link or browser history. Node handles survive only client navigation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { student, plazaStudents, enrollmentId, lesson } = require('./helpers/campus-fixture.cjs');
const { origin, out, plazaPath, signIn, ready, enter, capture, position, walkWithCamera, stageSelector } = require('./helpers/plaza-browser.cjs');
const { until, connection, leave } = require('./helpers/plaza-social.cjs');
const { menuPaths, menuEntries, schoolNav, schoolContent } = require('./helpers/school-sidebar.cjs');

const [home, search, bookings, campus, record, news, account] = menuPaths;
const lessonDetail = '/lessons/' + lesson.id;
const reservation = bookings + '/' + enrollmentId;
const preview = campus + '/preview?room=plaza';
const security = account + '/security';
const profile = '/student/profile', coupons = '/student/coupons', chat = '/student/chat';
const pages = new Map([
  [home, [home, /Test Student/]], [search, [search, /수업을 찾아보세요/]], [lessonDetail, [search, lesson.title]],
  [bookings, [bookings, '내 예약']], [reservation, [bookings, '예약 상세']],
  [campus, [campus, /가상 캠퍼스|Virtual Campus/]], [preview, [campus, /캠퍼스 광장|Campus Plaza/]],
  [plazaPath, [campus, 'Campus Plaza']], [record, [record, '내 학습 기록']],
  [news, [news, /학교 소식|School news/]], [account, [account, '계정·보안 설정']], [security, [account, '2단계 인증']],
  [profile, [account, student.name]], [coupons, [account, '쿠폰함']], [chat, [bookings, '채팅']],
]);
const report = { origin, startedAt: new Date().toISOString(), browserErrors: [], captures: [], desktop: [], mobile: {} };
const relativeUrl = url => url.pathname + url.search + url.hash;

async function trackShell(page) {
  return page.evaluateHandle(() => {
    const side = document.querySelector('[data-school-sidebar]');
    const nav = side.querySelector('nav');
    const pane = document.querySelector('[data-school-content]');
    const header = document.querySelector('[data-school-workspace] header');
    const links = [...nav.children];
    const original = [header, side, nav, pane, ...links];
    const state = { header, side, nav, pane, links, document, removals: 0 };
    const watch = new MutationObserver(records => {
      for (const change of records) {
        for (const removed of change.removedNodes) {
          if (original.some(node => removed === node || removed.contains(node))) state.removals++;
        }
      }
    });
    watch.observe(document, { childList: true, subtree: true });
    return { state, watch };
  });
}

async function readShell(handle) {
  return handle.evaluate(({ state }) => {
    const { side, nav, header, pane } = state;
    const round = value => +value.toFixed(2);
    function box(el) {
      const r = el.getBoundingClientRect();
      return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) };
    }
    const same = {
      document: document === state.document, header: header === document.querySelector('[data-school-workspace] header'),
      sidebar: side === document.querySelector('[data-school-sidebar]'), nav: nav === side.querySelector('nav'),
      content: pane === document.querySelector('[data-school-content]'),
      menuItems: state.links.every((el, i) => el === nav.children[i] && el.isConnected),
    };
    return { same, removals: state.removals, header: box(header), side: box(side), nav: box(nav),
      pane: box(pane), panelScroll: pane.scrollTop, sidebarScroll: side.scrollTop, documentScroll: window.scrollY,
      horizontalOverflow: Math.max(document.documentElement.scrollWidth - innerWidth, pane.scrollWidth - pane.clientWidth) };
  });
}

function assertFrame(actual, initial, where) {
  assert.ok(Object.values(actual.same).every(Boolean) && actual.removals === 0, 'Workspace DOM replaced at ' + where + ': ' + JSON.stringify(actual));
  for (const key of ['header', 'side', 'nav', 'pane']) {
    for (const edge of ['x', 'y', 'width', 'height']) {
      assert.ok(Math.abs(actual[key][edge] - initial[key][edge]) <= 1.5, key + ' moved at ' + where + ': ' + JSON.stringify({ before: initial[key], after: actual[key] }));
    }
  }
  assert.ok(actual.side.width > 95 && actual.pane.x >= actual.side.x + actual.side.width - 1, 'Content overlaps the fixed school menu');
  assert.equal(actual.documentScroll, 0, 'Desktop document scrolled at ' + where);
  assert.equal(actual.sidebarScroll, initial.sidebarScroll, 'Left menu scrolled with the right pane at ' + where);
  assert.ok(actual.horizontalOverflow <= 2, 'Horizontal overflow at ' + where + ': ' + actual.horizontalOverflow);
}

async function verifyPage(page, dest, handle, initial, results, how) {
  await page.waitForURL(url => relativeUrl(url) === dest);
  const [active, name] = pages.get(dest);
  const heading = schoolContent(page).getByRole('heading', { level: dest === news || dest === profile ? 2 : 1, name });
  await heading.waitFor();
  const menu = await menuEntries(page, active);
  assert.deepEqual(menu.map(item => item.label), results.menuLabels);
  if (dest === plazaPath) {
    await ready(page);
    await connection(page, 'online');
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.equal(await page.getByRole('button', { name: '대시보드 메뉴' }).count(), 0);
  }
  let newsBounds;
  if (dest === news) {
    newsBounds = await until(async () => {
      const box = await heading.boundingBox(), pane = await schoolContent(page).boundingBox();
      if (!box || box.y < pane.y - 1 || box.y + box.height > pane.y + pane.height + 1) return false;
      return { titleTop: +box.y.toFixed(2), titleBottom: +(box.y + box.height).toFixed(2), paneTop: pane.y, paneBottom: pane.y + pane.height };
    }, 'visible school news heading inside the right pane');
  }
  const frame = await readShell(handle);
  assertFrame(frame, initial, dest);
  results.routes.push({ how, path: dest, heading: (await heading.innerText()).replace(/\s+/g, ' '),
    active, menuItems: menu.length, sidebarX: frame.side.x, sidebarY: frame.side.y, rightScroll: frame.panelScroll,
    sameDocumentAndNodes: true, trackedRemovals: frame.removals, ...(newsBounds && { newsBounds }) });
}

async function scrollRight(page, handle, initial) {
  const pane = initial.pane;
  const before = await readShell(handle);
  const heading = schoolContent(page).getByRole('heading', { level: 1 });
  const head = await heading.boundingBox();
  await page.mouse.move(pane.x + pane.width * .64, pane.y + pane.height * .55);
  await page.mouse.wheel(0, 550);
  const after = await until(async () => {
    const result = await readShell(handle);
    return result.panelScroll - before.panelScroll > 35 && result;
  }, 'right pane moving independently under an actual mouse wheel');
  assertFrame(after, initial, 'scroll');
  const headingTravel = head.y - (await heading.boundingBox()).y;
  assert.ok(headingTravel >= 35, 'Right-hand content tethered to fixed frame');
  return { rightScroll: after.panelScroll - before.panelScroll, headingTravel, documentScroll: after.documentScroll,
    leftScroll: after.sidebarScroll, leftYBefore: before.side.y, leftYAfter: after.side.y };
}

async function headerControls(page) {
  const header = page.locator('[data-school-workspace] header:visible').first();
  const accountMenu = header.getByRole('button', { name: '내 계정 메뉴' });
  await accountMenu.click();
  assert.equal(await accountMenu.getAttribute('aria-expanded'), 'true');
  await header.locator('a[href="/student/profile"]:visible').waitFor();
  await header.getByRole('button', { name: '로그아웃' }).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await accountMenu.getAttribute('aria-expanded'), 'false');
  await header.getByRole('button', { name: /^알림/ }).click();
  const notifications = page.getByRole('dialog', { name: '알림' });
  await notifications.waitFor();
  await notifications.getByRole('button', { name: '닫기', exact: true }).click();
  await notifications.waitFor({ state: 'hidden' });
  return { accountMenu: true, profileLink: true, logoutControl: true, notificationPanelOpenedAndClosed: true };
}

async function desktop(page, width, height) {
  await page.setViewportSize({ width, height });
  const result = { viewport: { width, height }, menuLabels: (await menuEntries(page, home)).map(item => item.label), routes: [] };
  report.desktop.push(result);
  let handle = await trackShell(page);
  let frame = await readShell(handle);
  result.frame = frame;
  const verify = (dest, how) => verifyPage(page, dest, handle, frame, result, how);
  async function click(dest, scope) {
    await (scope || schoolNav(page)).locator('a[href="' + dest + '"]:visible').first().click();
    await verify(dest, scope ? 'right pane link' : 'sidebar link');
  }
  try {
    await verify(home, 'dashboard');
    result.headerControls = await headerControls(page);
    result.wheel = await scrollRight(page, handle, frame);
    await click(search);
    if (width === 1440) await capture(page, 'workspace-desktop-classes', report);
    await click(lessonDetail, schoolContent(page));
    await click(bookings);
    await click(reservation, schoolContent(page));
    await page.goBack(); await verify(bookings, 'browser back');
    await page.goForward(); await verify(reservation, 'browser forward');
    await click(campus);
    await click(preview, schoolContent(page));
    await click(plazaPath, schoolContent(page));
    if (width === 1440) await capture(page, 'workspace-desktop-plaza', report);
    await schoolNav(page).locator('a[href="' + record + '"]').focus();
    const before = await position(page);
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(200);
    await page.keyboard.up('ArrowLeft');
    assert.deepEqual(await position(page), before, 'Arrow keys in the school menu should leave the student in place');
    await page.locator(stageSelector).focus();
    await page.keyboard.down('ArrowLeft');
    try { await until(async () => (await position(page)).x < before.x - 4, 'walk after refocusing the map'); }
    finally { await page.keyboard.up('ArrowLeft'); }
    result.keyboardFocus = { sidebarFootPosition: before, mapFootPosition: await position(page) };
    await click(record);
    await click(news);
    await click(home);
    await click(news);
    await page.goBack(); await verify(home, 'hash back');
    await page.goForward(); await verify(news, 'hash forward');
    if (width === 1024) await capture(page, 'workspace-1024-news', report);
    await click(account);
    const header = page.locator('[data-school-navigation]:visible');
    await header.getByRole('button', { name: '내 계정 메뉴' }).click();
    await header.getByRole('link', { name: '내 정보' }).click();
    await verify(profile, 'account menu');
    await click(coupons, schoolContent(page));
    await page.getByRole('button', { name: '채팅 미리보기 열기' }).click();
    await page.getByRole('link', { name: '전체보기' }).click();
    await verify(chat, 'chat preview link');
    await click(account);
    await click(security, schoolContent(page));
    const reloadPath = width === 1440 ? security : news;
    if (reloadPath === news) await click(news);
    const oldTimeOrigin = await page.evaluate(() => performance.timeOrigin);
    await handle.evaluate(({ watch }) => watch.disconnect());
    await handle.dispose();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await menuEntries(page, pages.get(reloadPath)[0]);
    handle = await trackShell(page);
    frame = await readShell(handle);
    const navigation = await page.evaluate(() => ({ type: performance.getEntriesByType('navigation')[0]?.type, timeOrigin: performance.timeOrigin }));
    assert.equal(navigation.type, 'reload');
    assert.notEqual(navigation.timeOrigin, oldTimeOrigin);
    await verify(reloadPath, 'hard reload and new document');
    await click(home);
    result.reload = { path: reloadPath, newDocument: true, retainedFreshNodesOnNextClick: true };
  } finally {
    await handle.evaluate(({ watch }) => watch.disconnect()).catch(() => {});
    await handle.dispose();
  }
}

async function mobile(browser) {
  const ken = plazaStudents[1];
  const page = await signIn(browser, ken.name, ken.email, true, report);
  try {
    assert.equal(await schoolNav(page).count(), 0);
    const menu = schoolContent(page).locator('details').filter({ has: page.locator('nav') });
    await menu.locator('summary').tap();
    assert.equal(await menu.locator('nav > *:visible').count(), 10);
    await menu.locator('summary').tap();
    await enter(page); await connection(page, 'online');
    const stage = await page.locator(stageSelector).boundingBox();
    assert.equal(await schoolNav(page).count(), 0);
    assert.ok(stage.width >= 365 && stage.x >= 0 && stage.x + stage.width <= 391, 'Game lost its full phone width');
    const before = await position(page);
    const samples = await walkWithCamera(page, { x: 790, y: 849 }, true);
    assert.ok(samples.length > 2);
    await capture(page, 'workspace-mobile-plaza', report);
    await leave(page);
    await page.getByRole('heading', { name: /Ken/ }).waitFor();
    report.mobile = { viewport: page.viewportSize(), menuItemsInDashboardDisclosure: 10, desktopNavsVisible: 0,
      stage, from: before, touchArrival: samples.at(-1), movementFrames: samples.length, returnPath: relativeUrl(new URL(page.url())) };
  } finally { await page.context().close(); }
}

async function breakpoint(page) {
  const side = await page.locator('[data-school-sidebar]').elementHandle();
  try {
    const results = [];
    for (const [width, expected] of [[901, true], [900, false], [901, true]]) {
      await page.setViewportSize({ width, height: 768 });
      const visible = await page.locator('[data-school-sidebar]').isVisible();
      assert.equal(visible, expected, 'Desktop rail breakpoint at ' + width);
      assert.ok(await side.evaluate(el => el.isConnected && el === document.querySelector('[data-school-sidebar]')));
      results.push({ width, desktopMenuVisible: visible, sameElement: true });
    }
    return results;
  } finally { await side.dispose(); }
}

async function main() {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  fs.mkdirSync(out, { recursive: true });
  const installed = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(installed) ? installed : undefined });
  let page;
  try {
    report.browser = browser.version();
    report.playwright = require('playwright/package.json').version;
    page = await signIn(browser, student.name, student.email, false, report);
    await desktop(page, 1440, 900);
    await desktop(page, 1024, 768);
    report.breakpoint = await breakpoint(page);
    await page.context().close();
    await mobile(browser);
    assert.deepEqual(report.browserErrors, [], 'Unexpected browser or first-party HTTP errors');
    report.status = 'PASS';
  } catch (e) {
    report.status = 'FAIL'; report.failure = e.message; report.lastDesktopUrl = page?.url();
    throw e;
  } finally {
    report.finishedAt = new Date().toISOString();
    await browser.close();
    fs.writeFileSync(path.join(out, 'workspace-playwright.json'), JSON.stringify(report, null, 2) + '\n');
  }
}

main().then(() => console.log('PASS', path.join(out, 'workspace-playwright.json'))).catch(error => { console.error(error); process.exitCode = 1; });
