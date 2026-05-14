import { test, expect } from '@playwright/test'

const TENANT = process.env.E2E_TENANT_SLUG ?? 'acme'
const PARENT = process.env.E2E_PARENT_SLUG ?? 'news'
const CHILD = process.env.E2E_CHILD_SLUG ?? 'announcements'

const baseURL = 'http://localhost:3000'

test.describe('Category menu', () => {
  test('renders nav bar below Header on a tenant page', async ({ page }) => {
    await page.goto(`${baseURL}/${TENANT}/zh-TW`)
    const nav = page.getByTestId('category-nav')
    await expect(nav).toBeVisible()
  })

  test('clicking a top-level category navigates to its archive', async ({ page }) => {
    await page.goto(`${baseURL}/${TENANT}/zh-TW`)
    const nav = page.getByTestId('category-nav')
    await nav.getByRole('link', { name: new RegExp(PARENT, 'i') }).first().click()
    await expect(page).toHaveURL(new RegExp(`/${TENANT}/zh-TW/categories/${PARENT}$`))
    await expect(page.locator('h1')).toBeVisible()
  })

  test('nonexistent category slug returns 404', async ({ page }) => {
    const response = await page.goto(
      `${baseURL}/${TENANT}/zh-TW/categories/definitely-not-a-real-slug-xyz`,
    )
    expect(response?.status()).toBe(404)
  })

  test('switching locale keeps the user on the same slug-based URL', async ({ page }) => {
    await page.goto(`${baseURL}/${TENANT}/zh-TW/categories/${PARENT}`)
    await page.goto(`${baseURL}/${TENANT}/en/categories/${PARENT}`)
    // No 404 — same slug, en locale
    await expect(page.locator('h1')).toBeVisible()
  })
})
