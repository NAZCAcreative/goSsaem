const assert = require('node:assert/strict');

const menuPaths = ['/student/dashboard', '/student/search', '/student/bookings', '/student/campus', '/student/report', '/student/dashboard#school-news', '/account'];
const schoolNav = page => page.locator('[data-school-sidebar] nav:visible');
const schoolContent = page => page.locator('[data-school-content]');

async function menuEntries(page, activePage) {
  const nav = schoolNav(page);
  await nav.locator('a[href="' + activePage + '"][aria-current="page"]').waitFor();
  const entries = await nav.locator(':scope > *').evaluateAll(nodes => nodes.map(el => ({
    label: el.textContent.trim().replace(/\s+/g, ' '), path: el.getAttribute('href'), current: el.getAttribute('aria-current'),
    visible: el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0,
  })));
  assert.equal(entries.length, 10, 'All ten existing school menu items must remain');
  assert.deepEqual(entries.filter(row => row.path).map(row => row.path), menuPaths);
  assert.equal(entries.filter(row => !row.path && /준비 중|Soon/.test(row.label)).length, 3);
  assert.ok(entries.every(row => row.visible));
  assert.deepEqual(entries.filter(row => row.current && row.current !== 'false').map(row => row.path), [activePage]);
  return entries;
}

module.exports = { menuPaths, schoolNav, schoolContent, menuEntries };
