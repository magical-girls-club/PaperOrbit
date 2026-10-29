import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

// All actions use the actual UI; no game imports, injected state, or mocked physics.
test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.__runtimeErrors = errors;
  await page.goto('/'); // Playwright supplies a new isolated browser/storage context per test.
  await expect(page.getByRole('heading', { name: '任务控制中心' })).toBeVisible();
});

test.afterEach(async ({ page }) => {
  expect(page.__runtimeErrors, 'Browser console and uncaught JS errors').toEqual([]);
});

async function screenshot(page, testInfo, name) {
  await mkdir('artifacts', { recursive: true });
  const path = `artifacts/${testInfo.project.name}-${name}.png`;
  await page.screenshot({ path, fullPage: true, scale: 'css' });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

test('dashboard, navigation, locked modules and responsive screenshots', async ({ page }, testInfo) => {
  await expect(page.locator('#orbital-map > svg')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await screenshot(page, testInfo, 'dashboard');
  await page.getByRole('button', { name: '航天器组装', exact: true }).click();
  const hangar = page.getByRole('dialog', { name: '航天器组装机库' });
  await expect(hangar).toBeVisible();
  await expect(hangar.locator('[data-hg-action=launch]')).toBeEnabled();
  const craft = hangar.locator('.hg-craft-svg');
  const initialCraft = await craft.getAttribute('aria-label');
  const initialStats = await hangar.locator('.hg-vessel-stats').textContent();
  const initialCredits = await hangar.locator('.hg-credit').textContent();
  await hangar.getByRole('tab', { name: '推进系统' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(hangar.getByRole('tab', { name: '燃料舱' })).toHaveAttribute('aria-selected', 'true');
  await hangar.locator('[data-hg-part=extended]').click();
  await expect(hangar.locator('[data-hg-part=extended]')).toHaveAttribute('aria-pressed', 'true');
  await expect(hangar.locator('.hg-detail-title')).toContainText('T-180');
  await expect(hangar.locator('[data-hg-action=equip]')).toBeDisabled();
  await expect(hangar.locator('[data-hg-action=equip]')).toHaveText('科技尚未解锁');
  // Inspecting a locked part must not purchase it or modify the vessel.
  await expect(craft).toHaveAttribute('aria-label', initialCraft);
  await expect(hangar.locator('.hg-vessel-stats')).toHaveText(initialStats);
  await expect(hangar.locator('.hg-credit')).toHaveText(initialCredits);
  await hangar.locator('.hg-craft-svg [data-hg-slot=tool] .hg-part-fill').click();
  await expect(hangar.getByRole('tab', { name: '采集装置' })).toHaveAttribute('aria-selected', 'true');
  await hangar.locator('[data-hg-part=laser]').click();
  await expect(hangar.locator('.hg-requirement')).toContainText('激光采矿');
  await hangar.locator('.hg-craft-svg').scrollIntoViewIfNeeded();
  await screenshot(page, testInfo, 'hangar');
  await hangar.getByRole('button', { name: '关闭组装机库' }).click();
  await page.getByRole('button', { name: '科技研发', exact: true }).click();
  const research = page.getByRole('dialog', { name: '科技研发中心' });
  await expect(research.getByRole('button', { name: '研发', exact: true }).first()).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(research).not.toBeVisible();
  await page.getByRole('button', { name: '阅读飞行指南' }).click();
  await expect(page.getByRole('dialog', { name: '飞行指南' })).toBeVisible();
  await page.getByRole('button', { name: '关闭' }).click();
});

test('first flight: hold control, mine, physical return, claim, research, equip and reload', async ({ page }, testInfo) => {
  await page.locator('[data-action=launch]').click();
  await expect(page.locator('[data-live=status]')).toContainText('飞行中');
  const mobile = testInfo.project.name.startsWith('mobile');
  const thrust = page.locator(mobile ? '.mobile-flight-dock [data-hold=thrust]' : '.controlbar [data-hold=thrust]');
  await thrust.scrollIntoViewIfNeeded();
  const button = await thrust.boundingBox();
  await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2);
  await page.mouse.down();
  // Hold for four real seconds over many telemetry frames; a replaced button
  // or dropped pointer hold would leave the ship too far away to collect.
  await page.waitForTimeout(4000);
  await page.mouse.up();
  if (mobile) await page.locator('.mobile-flight-dock [data-action=collect]').tap();
  else await page.keyboard.press('e');
  await expect(page.locator('[data-live=cargo]')).toContainText('8 / 30');
  await screenshot(page, testInfo, 'flight');
  if (mobile) {
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: 'artifacts/mobile-chromium-flight-viewport.png', scale: 'css' });
  }
  await page.locator(mobile ? '.mobile-flight-dock [data-action=return]' : '.shipactions [data-action=return]').click();
  await page.locator('[data-action=warp]').click();
  await page.locator('[data-action=warp]').click();
  await expect(page.locator('[data-action=launch]')).toBeVisible({ timeout: 25_000 });
  await expect(page.locator('.missionbody .tag')).toHaveText('已完成');
  await page.getByRole('button', { name: '任务合约', exact: true }).click();
  const contracts = page.getByRole('dialog', { name: '任务合约' });
  await contracts.locator('.itemcard').filter({ has: page.getByRole('heading', { name: '迈向星海', exact: true }) }).getByRole('button', { name: '领取奖励' }).click();
  await contracts.locator('.itemcard').filter({ has: page.getByRole('heading', { name: '第一桶矿', exact: true }) }).getByRole('button', { name: '领取奖励' }).click();
  await page.getByRole('button', { name: '关闭' }).click();
  await page.getByRole('button', { name: '科技研发', exact: true }).click();
  await page.getByRole('dialog').locator('.itemcard').filter({ hasText: '激光采矿' }).getByRole('button', { name: '研发', exact: true }).click();
  await page.getByRole('button', { name: '关闭' }).click();
  await page.getByRole('button', { name: '航天器组装', exact: true }).click();
  const hangar = page.getByRole('dialog', { name: '航天器组装机库' });
  await hangar.getByRole('tab', { name: '采集装置' }).click();
  const toolPaths = () => hangar.locator('.hg-craft-svg [data-hg-slot=tool] path').evaluateAll(paths => paths.map(path => path.getAttribute('d')));
  const drillPaths = await toolPaths();
  const oldMass = await hangar.locator('.hg-vessel-stats > div').first().textContent();
  await hangar.locator('[data-hg-part=laser]').click();
  await expect(hangar.locator('[data-hg-action=equip]')).toBeEnabled();
  expect(await toolPaths()).toEqual(drillPaths); // Browsing alone does not change the craft.
  await hangar.locator('[data-hg-action=equip]').click();
  await expect(hangar.locator('[data-hg-action=equip]')).toBeDisabled();
  await expect(hangar.locator('.hg-craft-svg')).toHaveAttribute('aria-label', /激光采集器/);
  expect(await toolPaths()).not.toEqual(drillPaths);
  await expect(hangar.locator('.hg-vessel-stats > div').first()).not.toHaveText(oldMass);
  await screenshot(page, testInfo, 'hangar-upgraded');
  // Purchased ownership and equipped loadout both survive reload.
  await page.reload();
  await page.getByRole('button', { name: '航天器组装', exact: true }).click();
  await hangar.getByRole('tab', { name: '采集装置' }).click();
  await expect(hangar.locator('[data-hg-part=laser]')).toContainText('已装配');
  await expect(hangar.locator('.hg-craft-svg')).toHaveAttribute('aria-label', /激光采集器/);
  const credits = await hangar.locator('.hg-credit').textContent();
  await hangar.locator('[data-hg-part=drill]').click();
  await hangar.locator('[data-hg-action=equip]').click();
  expect(await toolPaths()).toEqual(drillPaths);
  await hangar.locator('[data-hg-part=laser]').click();
  await expect(hangar.locator('[data-hg-action=equip]')).toHaveText('装配此部件 →');
  await hangar.locator('[data-hg-action=equip]').click();
  await expect(hangar.locator('.hg-credit')).toHaveText(credits);
});

test('manual flight console: sustained throttle, cut-off and SAS controls', async ({ page }, testInfo) => {
  await page.locator('[data-action=launch]').click();
  const throttle = page.getByRole('slider', { name: '持续油门' });
  await expect(throttle).toHaveValue('0');
  await throttle.evaluate(input => input.scrollIntoView({ block: 'center' }));
  const box = await throttle.boundingBox();
  // Use an actual pointer gesture on the range, not injected DOM/game state.
  await page.mouse.click(box.x + box.width * .35, box.y + box.height / 2);
  await expect.poll(async () => Number(await throttle.inputValue())).toBeGreaterThan(20);
  await expect.poll(async () => Number(await throttle.inputValue())).toBeLessThan(50);
  await expect(page.locator('[data-live=actual-throttle]')).not.toHaveText('0%');
  await page.locator('[data-action=cut-throttle]').click();
  await expect(throttle).toHaveValue('0');
  await expect(page.locator('[data-live=actual-throttle]')).toHaveText('0%');
  const sas = page.locator('[data-action=sas]');
  await expect(sas).toHaveAttribute('aria-pressed', 'true');
  await sas.click();
  await expect(sas).toHaveAttribute('aria-pressed', 'false');
  const rate = () => page.locator('[data-live=attitude-rate]').innerText().then(text => Math.abs(Number.parseFloat(text)));
  await page.keyboard.down('d');
  await page.waitForTimeout(450);
  await page.keyboard.up('d');
  await expect.poll(rate).toBeGreaterThan(1);
  await page.waitForTimeout(350);
  await expect.poll(rate).toBeGreaterThan(1); // Inertia remains after release with SAS off.
  await sas.click();
  await expect(sas).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(rate).toBeLessThan(1);
  await page.keyboard.press('z');
  await expect(throttle).toHaveValue('100');
  await page.keyboard.press('x');
  await expect(throttle).toHaveValue('0');
  await expect(page.locator('[data-live=actual-throttle]')).toHaveText('0%');
  await screenshot(page, testInfo, 'flight-controls');
});

test('manual safe touchdown permits surface sampling and recovery', async ({ page }, testInfo) => {
  await page.locator('[data-action=launch]').click();
  // Coast along the real ballistic trajectory, then cancel most descending
  // velocity using reverse thrust. Timings are intentionally real browser time.
  await page.waitForTimeout(12_000);
  await page.keyboard.down('Space');
  await page.waitForTimeout(800);
  await page.keyboard.up('Space');
  await expect(page.locator('[data-live=status]')).toContainText('已着陆', { timeout: 12_000 });
  await expect(page.locator('.shipactions [data-action=collect]')).toContainText('采集地表样本');
  await page.locator('.shipactions [data-action=collect]').click();
  await expect(page.locator('[data-live=cargo]')).not.toContainText('0 / 30');
  await screenshot(page, testInfo, 'landed');
  await page.locator('[data-action=recover]').click();
  await expect(page.locator('[data-action=launch]')).toBeVisible();
});
