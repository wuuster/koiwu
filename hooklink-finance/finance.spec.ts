import { expect, test, type Page } from "@playwright/test"
import axe from "axe-core"
import { header } from "./ledger"

declare global { interface Window { axe: typeof axe } }

async function upload(page: Page, csv: string) {
  await page.getByLabel("CSV file").setInputFiles({
    name: "demo.csv", mimeType: "text/csv", buffer: Buffer.from(csv)
  })
}

test("import, exact totals, category drill-down and sorting", async ({page}) => {
  await page.goto("/")
  await page.getByRole("link", {name: "Import CSV"}).click()
  await upload(page, [
    header,
    'B,2024-02-29,"Rent, ""east""",Rent,Completed,-999999999999999.99,12345678',
    "A,2024-02-29,Pay,Salary,Completed,999999999999999.98,123456789",
    "",
    "A,2024-02-30,Pay,Salary,Completed,0,123",
    "C,2024-03-01,Bus,Travel,Pending,-11,123456789012"
  ].join("\r\n"))
  await expect(page.getByText("Imported 3 rows. 1 rows skipped.")).toBeVisible()
  await expect(page.getByRole("table", {name: "Skipped rows"}).getByRole("row")).toHaveCount(5)
  await upload(page, "wrong")
  await expect(page.getByRole("alert")).toBeVisible()
  await page.getByRole("link", {name: "Overview"}).click()
  await expect(page.getByRole("group", {name: "Net", exact: true})).toContainText("-$0.01")
  await page.getByRole("button", {name: "View Net by month as table"}).click()
  await expect(page.getByRole("table", {name: "Net by month"})).toContainText("2024-02")
  await page.getByRole("button", {name: "View Money out by category as table"}).click()
  await page.getByRole("button", {name: "Rent"}).click()
  await expect(page.getByRole("heading", {name: "Transactions"})).toBeFocused()
  await expect(page.getByText("1 transactions")).toBeVisible()
  const grid = page.getByRole("table", {name: "Transactions"})
  await expect(grid).toContainText("•••• 5678")
  await expect(grid).toContainText("-$999,999,999,999,999.99")
  await expect(grid).not.toContainText("12345678")
  await expect(grid).toContainText('Rent, "east"')
  await page.getByRole("button", {name: "Clear filters"}).click()
  await expect(page.getByRole("group", {name: "Filtered total"})).toContainText("-$11.01")
  const amount = grid.getByRole("columnheader", {name: "Amount"})
  await amount.click()
  await expect(amount).toHaveAttribute("aria-sort", "ascending")
  await expect(grid.getByRole("row").nth(1)).toContainText("Rent")
  await amount.click()
  await expect(grid.getByRole("row").nth(1)).toContainText("Pay")
  await page.getByLabel("Search", {exact: true}).fill("pay")
  await page.getByLabel("Status", {exact: true}).selectOption("Failed")
  await expect(page.getByText("No matching transactions")).toBeVisible()
})

for (const colorScheme of ["light", "dark"] as const) {
  test("mobile layout and WCAG checks in " + colorScheme, async ({page}) => {
    const errors: string[] = []
    page.on("pageerror", error => errors.push(error.message))
    page.on("console", message => {if (message.type() === "error") errors.push(message.text())})
    await page.setViewportSize({width: 375, height: 812})
    await page.emulateMedia({colorScheme})
    await page.goto("/")
    await page.addScriptTag({content: axe.source})
    async function check() {
      const result = await page.evaluate(async () => {
        const report = await window.axe.run(document, {runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]})
        return {width: document.documentElement.scrollWidth, violations: report.violations.map(v => [v.id, v.nodes.map(n => n.target)])}
      })
      expect(result).toEqual({width: 375, violations: []})
    }
    await check()
    await page.getByRole("button", {name: "Load sample data"}).click()
    await expect(page.getByRole("group", {name: "Transactions"})).toContainText("1,200")
    await page.locator("svg").first().waitFor()
    await check()
    await page.getByRole("button", {name: "Rent", exact: true}).click()
    await page.getByRole("table", {name: "Transactions"}).waitFor()
    await check()
    await page.getByRole("link", {name: "Import", exact: true}).click()
    await check()
    await page.getByRole("switch", {name: "Dark theme"}).click()
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme === "dark" ? "light" : "dark")
    expect(errors).toEqual([])
  })
}

test("empty files preserve the ledger and successful imports replace it", async ({page}) => {
  await page.goto("/#Import")
  const row = "A,2025-05-01,Office,Rent,Completed,-12.50,12345678"
  await upload(page, header + "\n" + row)
  await expect(page.getByText("Imported 1 rows. 0 rows skipped.")).toBeVisible()
  await upload(page, "")
  await expect(page.getByRole("alert")).toBeVisible()
  await page.getByRole("link", {name: "Transactions"}).click()
  await expect(page.getByRole("table", {name: "Transactions"})).toContainText("Office")
  await page.getByRole("link", {name: "Import", exact: true}).click()
  await upload(page, header + "\n" + row.replace("Office", "Home"))
  await expect(page.getByText("Imported 1 rows. 0 rows skipped.")).toBeVisible()
  await page.getByRole("link", {name: "Transactions"}).click()
  await expect(page.getByRole("table", {name: "Transactions"})).toContainText("Home")
  await expect(page.getByRole("table", {name: "Transactions"})).not.toContainText("Office")
})

test("100,000 rows respond to category, search and status changes", async ({page}) => {
  await page.goto("/#Import")
  const rows = [header]
  for (let i = 0; i < 100000; i++) {
    const category = i % 2 ? "Salary" : "Rent"
    const status = i % 3 ? "Completed" : "Pending"
    rows.push([i, "2026-01-05", "Payment " + i, category, status, i % 2 ? "120.01" : "-87.20", "12345678"].join(","))
  }
  await upload(page, rows.join("\n"))
  await expect(page.getByText("Imported 100000 rows. 0 rows skipped.")).toBeVisible({timeout: 20000})
  await page.getByRole("link", {name: "Overview"}).click()
  await page.getByRole("button", {name: "Rent", exact: true}).waitFor()
  const timings = await page.evaluate(async () => {
    async function measure(action: () => void, count: number) {
      const start = performance.now()
      action()
      while (document.querySelector('[role="status"]')?.textContent !== count + " transactions" ||
          !document.querySelector("tbody td")?.textContent?.includes("2026-01-05") || document.querySelector("table")?.getAttribute("aria-rowcount") !== String(count + 1)) {
        if (performance.now() - start > 1000) throw new Error("Results did not update")
        await new Promise(requestAnimationFrame)
      }
      await new Promise(requestAnimationFrame)
      return performance.now() - start
    }
    const category = await measure(() => document.querySelector<HTMLButtonElement>('.spending button')!.click(), 50000)
    const search = await measure(() => {
      const input = document.querySelector<HTMLInputElement>('input[type="search"]')!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "payment 1")
      input.dispatchEvent(new Event("input", {bubbles: true}))
    }, 5555)
    const status = await measure(() => {
      const select = document.querySelectorAll("select")[1]
      select.value = "Pending"
      select.dispatchEvent(new Event("change", {bubbles: true}))
    }, 1853)
    return {category, search, status}
  })
  console.log("Milliseconds", timings)
  for (const elapsed of Object.values(timings)) expect(elapsed).toBeLessThan(100)
})
