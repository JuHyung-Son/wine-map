// The country switcher returns to the selected region, not directly to the map.
export async function switchInDrawer(page, name) {
  const drawer = page.locator('.drawer.open');
  await drawer.locator('.drawer-back').click();
  await drawer.locator('.drawer-options').getByText(name, { exact: true }).click();
  await drawer.getByRole('heading', { name, level: 2, exact: true }).waitFor();
}

export async function selectRegion(page, name, mobile) {
  if (!mobile) return page.getByRole('radio', { name, exact: true }).click();
  await page.locator('.region-explore').click();
  await switchInDrawer(page, name);
  await page.locator('.drawer-head button').click();
}
