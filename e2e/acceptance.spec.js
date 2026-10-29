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
  await expect(hangar.locator('[data-action=launch]')).toBeInViewport();
  await expect(hangar.getByRole('button', { name: '未解锁' }).first()).toBeDisabled();
  await screenshot(page, testInfo, 'hangar');
  await hangar.getByRole('button', { name: '关闭' }).click();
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
  await page.getByRole('dialog').locator('.itemcard').filter({ hasText: 'L-02 / 激光采集器' }).getByRole('button', { name: '装配', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '航天器组装', exact: true }).click();
  await expect(page.getByRole('dialog').locator('.itemcard').filter({ hasText: 'L-02 / 激光采集器' }).getByRole('button', { name: '已装配', exact: true })).toBeDisabled();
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
