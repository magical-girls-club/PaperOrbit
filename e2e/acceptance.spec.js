import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

// All actions use the actual UI; no game imports, injected state, or mocked physics.
test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.__runtimeErrors = errors;
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '纸上星航' })).toBeVisible();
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
  await expect(page.locator('#paper-stage')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await screenshot(page, testInfo, 'dashboard');
  await page.locator('[data-focus=system]').click();
  await expect(page.locator('[data-focus=system]')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(550);
  await screenshot(page, testInfo, 'system');
  await page.locator('[data-focus=ship]').click();
  await page.getByRole('button', { name: '航天器组装', exact: true }).click();
  const hangar = page.getByRole('dialog', { name: '航天器组装机库' });
  await expect(hangar).toBeVisible();
  await expect(hangar.locator('[data-hg-action=launch]')).toBeEnabled();
  const craft = hangar.locator('.hg-craft-svg');
  const initialCraft = await craft.getAttribute('aria-label');
  const initialStats = await hangar.locator('.hg-vessel-stats').textContent();
  const initialCredits = await hangar.locator('.hg-credit').first().textContent();
  await hangar.getByRole('tab', { name: '推进系统' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(hangar.getByRole('tab', { name: '燃料舱' })).toHaveAttribute('aria-selected', 'true');
  await hangar.locator('[data-hg-part=extended]').click();
  await expect(hangar.locator('[data-hg-part=extended]')).toHaveAttribute('aria-pressed', 'true');
  await expect(hangar.locator('.hg-detail-title')).toContainText('T-18');
  await expect(hangar.locator('[data-hg-action=equip]')).toBeDisabled();
  await expect(hangar.locator('[data-hg-action=equip]')).toHaveText('科技尚未解锁');
  await expect(craft).toHaveAttribute('aria-label', initialCraft);
  await expect(hangar.locator('.hg-vessel-stats')).toHaveText(initialStats);
  await expect(hangar.locator('.hg-credit').first()).toHaveText(initialCredits);
  await hangar.locator('.hg-craft-svg [data-hg-slot=tool] .hg-part-fill').click();
  await expect(hangar.getByRole('tab', { name: '采集装置' })).toHaveAttribute('aria-selected', 'true');
  await hangar.locator('[data-hg-part=laser]').click();
  await expect(hangar.locator('.hg-requirement')).toContainText('激光烧蚀采矿');
  await hangar.getByRole('tab', { name: '燃料舱' }).click();
  await hangar.locator('[data-hg-stack="upper:1"]').click();
  await expect(hangar.locator('.hg-stack-control strong')).toHaveText('2 节');
  await expect(hangar.locator('.hg-vessel-stats')).not.toHaveText(initialStats);
  await hangar.locator('[data-hg-stack="upper:-1"]').click();
  await expect(hangar.locator('.hg-stack-control strong')).toHaveText('1 节');
  await hangar.getByRole('tab', { name: '多级助推' }).click();
  await expect(hangar.getByRole('tab', { name: '多级助推' })).toHaveAttribute('aria-selected', 'true');
  await hangar.locator('[data-hg-part=b04]').click();
  await expect(hangar.locator('.hg-requirement')).toContainText('多级火箭与助推');
  await hangar.locator('[data-hg-subtab=lowerEngine]').click();
  await hangar.locator('[data-hg-part=atlas]').click();
  await expect(hangar.locator('[data-hg-action=equip]')).toBeDisabled();
  await expect(hangar.locator('.hg-credit').first()).toHaveText(initialCredits);
  await hangar.getByRole('tab', { name: '采集装置' }).click();
  await hangar.locator('.hg-craft-svg').scrollIntoViewIfNeeded();
  await screenshot(page, testInfo, 'hangar');
  await hangar.getByRole('button', { name: '关闭组装机库' }).click();
  await page.getByRole('button', { name: '科技研发', exact: true }).click();
  const research = page.getByRole('dialog', { name: '科技研发中心' });
  await expect(research.getByRole('button', { name: '研发', exact: true }).first()).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(research).not.toBeVisible();
  await page.getByRole('button', { name: '操作指南', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '飞行指南' })).toBeVisible();
  await page.getByRole('button', { name: '关闭' }).click();
  await page.getByRole('button', { name: '存档管理', exact: true }).click();
  const saves = page.getByRole('dialog', { name: '存档管理' });
  await expect(saves).toBeVisible();
  await expect(saves.locator('[data-load-slot=slot1]')).toBeDisabled();
  await saves.locator('[data-save-slot=slot1]').click();
  await expect(saves.locator('[data-load-slot=slot1]')).toBeEnabled();
  await screenshot(page, testInfo, 'saves');
  await page.getByRole('button', { name: '关闭' }).click();
});

test('liftoff, parachute landing, surface sampling, recovery, claim, research and equip', async ({ page }, testInfo) => {
  await page.locator('[data-action=launch]:visible').click();
  const warpReadout = page.locator('[data-live=warp]');
  await expect(warpReadout).toHaveText('×1');
  for (let i = 0; i < 4; i++) await page.locator('[data-action=warp-up]').click();
  await expect(warpReadout).toHaveText('×5');
  await page.locator('[data-action=warp-down]').click();
  await expect(warpReadout).toHaveText('×4');
  await page.locator('[data-action=warp-up]').click();
  await expect(warpReadout).toHaveText('×5');
  const mobile = testInfo.project.name.startsWith('mobile');
  const thrust = page.locator('.controlbar [data-hold=thrust]');
  await thrust.scrollIntoViewIfNeeded();
  const button = await thrust.boundingBox();
  await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2400); // ~12s sim climb (~300m altitude)
  await page.mouse.up();
  await expect(page.locator('[data-live=status]')).toContainText('飞行中');
  await screenshot(page, testInfo, 'flight');
  if (mobile) {
    await page.screenshot({ path: 'artifacts/mobile-chromium-flight-viewport.png', scale: 'css' });
  }
  await page.waitForTimeout(1400);
  await page.locator('.vessel-panel [data-action=chute]').click();
  await expect(page.locator('.vessel-panel [data-action=chute]')).toContainText('降落伞已展开');
  await expect(page.locator('[data-live=status]')).toContainText('已着陆', { timeout: 25_000 });
  await page.locator('.vessel-panel [data-action=collect]').click();
  await expect(page.locator('[data-live=cargo]')).toContainText('8 / 30');
  await screenshot(page, testInfo, 'landed');
  await page.locator('[data-action=recover]').click();
  await expect(page.locator('[data-action=launch]:visible')).toBeVisible();

  await page.getByRole('button', { name: '任务合约', exact: true }).click();
  const contracts = page.getByRole('dialog', { name: '任务合约' });
  await contracts.locator('.itemcard').filter({ has: page.getByRole('heading', { name: '星际采样', exact: true }) }).getByRole('button', { name: '领取奖励' }).click();
  await page.getByRole('button', { name: '关闭' }).click();

  await page.getByRole('button', { name: '科技研发', exact: true }).click();
  await page.getByRole('dialog').locator('.itemcard').filter({ hasText: '激光烧蚀采矿' }).getByRole('button', { name: '研发', exact: true }).click();
  await page.getByRole('button', { name: '关闭' }).click();

  await page.getByRole('button', { name: '航天器组装', exact: true }).click();
  const hangar = page.getByRole('dialog', { name: '航天器组装机库' });
  await hangar.getByRole('tab', { name: '采集装置' }).click();
  const toolPaths = () => hangar.locator('.hg-craft-svg [data-hg-slot=tool] path').evaluateAll(paths => paths.map(path => path.getAttribute('d')));
  const drillPaths = await toolPaths();
  const oldMass = await hangar.locator('.hg-vessel-stats > div').first().textContent();
  await hangar.locator('[data-hg-part=laser]').click();
  await expect(hangar.locator('[data-hg-action=equip]')).toBeEnabled();
  expect(await toolPaths()).toEqual(drillPaths);
  await hangar.locator('[data-hg-action=equip]').click();
  await expect(hangar.locator('[data-hg-action=equip]')).toBeDisabled();
  await expect(hangar.locator('.hg-craft-svg')).toHaveAttribute('aria-label', /激光烧蚀采集器/);
  expect(await toolPaths()).not.toEqual(drillPaths);
  await expect(hangar.locator('.hg-vessel-stats > div').first()).not.toHaveText(oldMass);
  await screenshot(page, testInfo, 'hangar-upgraded');

  await page.reload();
  await page.getByRole('button', { name: '航天器组装', exact: true }).click();
  await hangar.getByRole('tab', { name: '采集装置' }).click();
  await expect(hangar.locator('[data-hg-part=laser]')).toContainText('已装配');
  const credits = await hangar.locator('.hg-credit').first().textContent();
  await hangar.locator('[data-hg-part=drill]').click();
  await hangar.locator('[data-hg-action=equip]').click();
  expect(await toolPaths()).toEqual(drillPaths);
  await hangar.locator('[data-hg-part=laser]').click();
  await expect(hangar.locator('[data-hg-action=equip]')).toHaveText('装配此部件 →');
  await hangar.locator('[data-hg-action=equip]').click();
  await expect(hangar.locator('.hg-credit').first()).toHaveText(credits);
});

test('manual flight console: sustained throttle, cut-off and SAS modes', async ({ page }, testInfo) => {
  await page.locator('[data-action=launch]:visible').click();
  const throttle = page.getByRole('slider', { name: '持续油门' });
  await expect(throttle).toHaveValue('0');
  await throttle.evaluate(input => input.scrollIntoView({ block: 'center' }));
  const box = await throttle.boundingBox();
  await page.mouse.click(box.x + box.width * 0.35, box.y + box.height / 2);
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
  await page.keyboard.press('z');
  await expect(throttle).toHaveValue('100');
  await page.waitForTimeout(800); // lift off pad so vessel is free to rotate
  const rate = () => page.locator('[data-live=attitude-rate]').innerText().then(text => Math.abs(Number.parseFloat(text)));
  await page.keyboard.down('d');
  await page.waitForTimeout(450);
  await page.keyboard.up('d');
  await expect.poll(rate).toBeGreaterThan(1);
  await sas.click();
  await expect(sas).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(rate).toBeLessThan(2);
  await page.locator('[data-sas-mode=prograde]').click();
  await expect(page.locator('[data-sas-mode=prograde]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('x');
  await expect(throttle).toHaveValue('0');
  await expect(page.locator('[data-live=actual-throttle]')).toHaveText('0%');
  await page.locator('.warp-group [data-action=pause]').click();
  await expect(page.locator('[data-live=pause-banner]')).toBeVisible();
  await page.locator('[data-live=pause-banner] [data-action=pause]').click();
  await expect(page.locator('[data-live=pause-banner]')).toBeHidden();
  await screenshot(page, testInfo, 'flight-controls');
});

test('high-speed impact blocks recovery and terminateMission resets to pad', async ({ page }) => {
  await page.locator('[data-action=launch]:visible').click();
  for (let i = 0; i < 4; i++) await page.locator('[data-action=warp-up]').click(); // 5x warp
  const thrust = page.locator('.controlbar [data-hold=thrust]');
  const button = await thrust.boundingBox();
  await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2400);
  await page.mouse.up();
  await expect(page.locator('[data-live=status]')).toContainText('失事', { timeout: 25_000 });
  await page.locator('[data-action=recover]').click();
  await expect(page.locator('[data-live=status]')).toContainText('失事');
  await page.locator('[data-action=terminate]').click();
  await expect(page.locator('[data-action=launch]:visible')).toBeVisible();
});
