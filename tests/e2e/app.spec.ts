import { expect, test } from "@playwright/test"

test("dashboard loads real local library statistics", async ({ page }) => {
  await page.goto("/")

  await expect(
    page.getByRole("heading", { name: "Good to have you back." })
  ).toBeVisible()
  await expect(page.getByText("Tracks in library")).toBeVisible()
  await expect(
    page.getByText("A private library for music you own and audio you are permitted to keep.")
  ).toBeVisible()
})

test("primary navigation opens the downloads queue", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("link", { name: "Downloads", exact: true }).click()
  await expect(page).toHaveURL(/\/downloads$/)
  await expect(page.getByRole("heading", { name: "Downloads" })).toBeVisible()
})

test("local health endpoint reports the running app", async ({ request }) => {
  const response = await request.get("/api/system/health")
  expect(response.ok()).toBeTruthy()
  await expect(response.json()).resolves.toMatchObject({
    data: { status: "ok", application: "WaveVault" },
  })
})
