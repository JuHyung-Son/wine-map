// The country switcher returns to the selected region, not directly to the map.
export async function switchInDrawer(page, name) {
  const drawer = page.locator('.drawer.open');
  await drawer.locator('.drawer-back').click();
  const option = drawer.locator('.drawer-options').getByText(name, { exact: true });
  const group = drawer.locator('.drawer-regions details').filter({ has: page.getByText(name, { exact: true }) });
  if (!await group.evaluate(el => el.open)) await group.locator('summary').click();
  await option.click();
  await drawer.getByRole('heading', { name, level: 2, exact: true }).waitFor();
}

export async function selectRegion(page, name, mobile) {
  if (!mobile) {
    const menu = page.locator('#region-options');
    const option = menu.getByText(name, { exact: true });
    await page.locator('.region-trigger').click();
    if (await option.count()) return option.click();
    await page.locator('.country-trigger').click();
    const countries = await menu.locator('button').allTextContents();
    for (const country of countries) {
      await menu.getByText(country, { exact: true }).click();
      if (await option.count()) return option.click();
      await page.locator('.country-trigger').click();
    }
    throw new Error('Region not found: ' + name);
  }
  await page.locator('.region-explore').click();
  await switchInDrawer(page, name);
  await page.locator('.drawer-head button').click();
}
