import { expect, test, type Page } from "@playwright/test"
import axe from "axe-core"
import { header } from "./ledger"

declare global {
  interface Window {
    axe: typeof axe
  }
}

async function upload(page: Page, csv: string) {
  await page.getByLabel("CSV file").setInputFiles({
    name: "demo.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  })
}

test("import, exact totals, category drill-down and sorting", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("link", { name: "Import CSV" }).click()
  await upload(
    page,
    [
      header,
      'B,2024-02-29,"Rent, ""east""",Rent,Completed,-999999999999999.99,12345678',
      "A,2024-02-29,Pay,Salary,Completed,999999999999999.98,123456789",
      "",
      "A,2024-02-30,Pay,Salary,Completed,0,123",
      "C,2024-03-01,Bus,Travel,Pending,-11,123456789012",
    ].join("\r\n"),
  )
  await expect(page.getByText("Imported 3 rows. 1 rows skipped.")).toBeVisible()
  await expect(page.getByRole("table", { name: "Skipped rows" }).getByRole("row")).toHaveCount(
    5,
  )
  await upload(page, "wrong")
  await expect(page.getByRole("alert")).toBeVisible()
  await page.getByRole("link", { name: "Overview" }).click()
  await expect(page.getByRole("alert")).toHaveCount(0)
  await expect(page.getByRole("group", { name: "Net", exact: true })).toContainText("-$0.01")
  await page.getByRole("button", { name: "View Net by month as table" }).click()
  await expect(page.getByRole("table", { name: "Net by month" })).toContainText("2024-02")
  await page.getByRole("button", { name: "View Money out by category as table" }).click()
  await page.getByRole("button", { name: "Rent" }).click()
  await expect(page.getByRole("heading", { name: "Transactions" })).toBeFocused()
  await expect(page.getByText("1 transactions")).toBeVisible()
  const grid = page.getByRole("table", { name: "Transactions" })
  await expect(grid).toContainText("•••• 5678")
  await expect(grid).toContainText("-$999,999,999,999,999.99")
  await expect(grid).not.toContainText("12345678")
  await expect(grid).toContainText('Rent, "east"')
  await page.getByRole("button", { name: "Clear filters" }).click()
  await expect(page.getByRole("group", { name: "Filtered total" })).toContainText("-$11.01")
  const amount = grid.getByRole("columnheader", { name: "Amount" })
  await amount.click()
  await expect(amount).toHaveAttribute("aria-sort", "ascending")
  await expect(grid.getByRole("row").nth(1)).toContainText("Rent")
  await amount.click()
  await expect(grid.getByRole("row").nth(1)).toContainText("Pay")
  await page.getByLabel("Search", { exact: true }).fill("pay")
  await page.getByLabel("Status", { exact: true }).selectOption("Failed")
  await expect(page.getByText("No matching transactions")).toBeVisible()
})

for (const colorScheme of ["light", "dark"] as const) {
  test("mobile layout and WCAG checks in " + colorScheme, async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    await page.setViewportSize({ width: 375, height: 812 })
    await page.emulateMedia({ colorScheme })
    await page.goto("/")
    await page.addScriptTag({ content: axe.source })
    async function check() {
      const result = await page.evaluate(async () => {
        const report = await window.axe.run(document, {
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        })
        return {
          width: document.documentElement.scrollWidth,
          violations: report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        }
      })
      expect(result).toEqual({ width: 375, violations: [] })
    }
    await check()
    await page.getByRole("button", { name: "Load sample data" }).click()
    await expect(page.getByRole("group", { name: "Transactions" })).toContainText("1,200")
    await page.locator("svg").first().waitFor()
    await check()
    await page.getByRole("button", { name: "Rent", exact: true }).click()
    await page.getByRole("table", { name: "Transactions" }).waitFor()
    await check()
    await page.getByRole("link", { name: "Import", exact: true }).click()
    await check()
    await page.getByRole("switch", { name: "Dark theme" }).click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      colorScheme === "dark" ? "light" : "dark",
    )
    expect(errors).toEqual([])
  })
}

test("empty files preserve the ledger and successful imports replace it", async ({ page }) => {
  await page.goto("/#Import")
  const row = "A,2025-05-01,Office,Rent,Completed,-12.50,12345678"
  await upload(page, header + "\n" + row)
  await expect(page.getByText("Imported 1 rows. 0 rows skipped.")).toBeVisible()
  await upload(page, "")
  await expect(page.getByRole("alert")).toBeVisible()
  await page.getByRole("link", { name: "Transactions" }).click()
  await expect(page.getByText("Unable to read this file", { exact: false })).toHaveCount(0)
  await expect(page.getByRole("table", { name: "Transactions" })).toContainText("Office")
  await page.getByRole("link", { name: "Import", exact: true }).click()
  await upload(page, header + "\n" + row.replace("Office", "Home"))
  await expect(page.getByText("Imported 1 rows. 0 rows skipped.")).toBeVisible()
  await page.getByRole("link", { name: "Transactions" }).click()
  await expect(page.getByRole("table", { name: "Transactions" })).toContainText("Home")
  await expect(page.getByRole("table", { name: "Transactions" })).not.toContainText("Office")
})

test("a failed import reports its error after navigation and clears on the next page", async ({
  page,
}) => {
  await page.goto("/#Import")
  let releaseWorker!: () => void
  const workerReady = new Promise<void>((resolve) => {
    releaseWorker = resolve
  })
  await page.route("**/import.worker-*.js", async (route) => {
    await workerReady
    await route.continue()
  })
  await upload(page, "wrong")
  await page.getByRole("link", { name: "Overview" }).click()
  await expect(page.getByRole("heading", { name: "Overview" })).toBeFocused()
  await expect(page.getByText("Importing…")).toBeVisible()
  releaseWorker()
  await expect(page.getByRole("alert")).toContainText("Check the CSV header")
  await page.getByRole("link", { name: "Transactions" }).click()
  await expect(page.getByRole("alert")).toHaveCount(0)
})

test("header-only CSV replaces existing data with zero rows", async ({ page }) => {
  await page.goto("/#Import")
  await upload(page, header + "\nA,2026-01-01,Pay,Salary,Completed,12,12345678")
  await expect(page.getByText("Imported 1 rows. 0 rows skipped.")).toBeVisible()
  await upload(page, header)
  await expect(page.getByText("Imported 0 rows. 0 rows skipped.")).toBeVisible()
  await page.getByRole("link", { name: "Overview" }).click()
  await expect(page.getByText("No transactions yet")).toBeVisible()
})

test("monthly bars show exact gains and losses, including tiny nonzero months", async ({
  page,
}) => {
  await page.goto("/#Import")
  await upload(
    page,
    [
      header,
      "A,2026-01-01,Pay,Salary,Completed,8200,12345678",
      "B,2026-02-01,Fare,Travel,Completed,-12,12345678",
      "C,2026-03-01,Paper,Supplies,Completed,-0.01,12345678",
      "D,2026-04-01,Refund,Travel,Completed,-8200,12345678",
      "E,2026-05-01,Pending,Rent,Pending,-3,12345678",
    ].join("\n"),
  )
  await expect(page.getByText("Imported 5 rows. 0 rows skipped.")).toBeVisible()
  await page.getByRole("link", { name: "Overview" }).click()
  const monthly = page.getByRole("list", { name: "Net by month" })
  await expect(monthly.getByRole("listitem")).toHaveText([
    "2026-01$8,200.00",
    "2026-02-$12.00",
    "2026-03-$0.01",
    "2026-04-$8,200.00",
  ])
  const bars = page.locator(".monthly [data-hl-part=mark]:not([width='0'])")
  await expect(bars).toHaveCount(4)
  const marks = await bars.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { x, width } = (node as SVGRectElement).getBBox()
      const { top, height } = node.getBoundingClientRect()
      return {
        left: x,
        right: x + width,
        width,
        center: top + height / 2,
        color: getComputedStyle(node).fill,
      }
    }),
  )
  const [gain, ...losses] = marks
  const gridLines = await page
    .locator(".monthly [data-hl-part=grid]")
    .evaluateAll((nodes) => nodes.map((node) => (node as SVGLineElement).x1.baseVal.value))
  expect(gridLines.some((x) => Math.abs(x - gain.left) < 0.5)).toBe(true)
  expect(losses[2].width).toBeCloseTo(gain.width, 1)
  for (const loss of losses) {
    expect(loss.right).toBeCloseTo(gain.left, 1)
    expect(loss.width).toBeGreaterThan(0)
    expect(loss.color).not.toBe(gain.color)
  }
  const centers = await monthly.getByRole("listitem").evaluateAll((nodes) =>
    nodes.map((node) => {
      const { top, height } = node.getBoundingClientRect()
      return top + height / 2
    }),
  )
  marks.forEach((mark, i) => expect(Math.abs(mark.center - centers[i])).toBeLessThan(0.5))
  await page.getByRole("button", { name: "View Net by month as table" }).click()
  await expect(page.getByRole("table", { name: "Net by month" })).toContainText("-$0.01")
})

test("100,000 invalid rows stay responsive and every problem is reachable", async ({
  page,
}) => {
  await page.goto("/#Import")
  const rows = [header]
  for (let i = 0; i < 100000; i++) {
    rows.push(i + ",2026-02-30,Office,Rent,Completed,-12.50,12345678")
  }
  await page.evaluate(() => {
    let previous = performance.now()
    const gaps: number[] = []
    function frame() {
      const now = performance.now()
      gaps.push(now - previous)
      previous = now
      requestAnimationFrame(frame)
    }
    document.querySelector("input[type=file]")!.addEventListener(
      "change",
      () => {
        previous = performance.now()
        requestAnimationFrame(frame)
      },
      { once: true },
    )
    Object.assign(window, { gaps })
  })
  await upload(page, rows.join("\n"))
  await expect(page.getByText("Imported 0 rows. 100000 rows skipped.")).toBeVisible()
  const table = page.getByRole("table", { name: "Skipped rows" })
  await expect(table.getByRole("row")).toHaveCount(51)
  await expect(table.getByRole("row").nth(1)).toContainText("2")
  await page.getByRole("button", { name: "Page 2000" }).click()
  await expect(table.getByRole("row").last()).toContainText("100001")
  await page.getByRole("button", { name: "Previous" }).click()
  await expect(table.getByRole("row").last()).toContainText("99951")
  await page.getByRole("link", { name: "Overview" }).click()
  await expect(page.getByText("No transactions yet")).toBeVisible()
  const longest = await page.evaluate(() =>
    Math.max(...(window as unknown as Window & { gaps: number[] }).gaps),
  )
  console.log("Longest frame during invalid import and navigation", longest)
  expect(longest).toBeLessThan(250)
})

test("100,000 rows respond to category, search and status changes", async ({ page }) => {
  await page.goto("/#Import")
  const rows = [header]
  for (let i = 0; i < 100000; i++) {
    const category = i % 2 ? "Salary" : "Rent"
    const status = i % 3 ? "Completed" : "Pending"
    rows.push(
      [
        i,
        "2026-01-05",
        "Payment " + i,
        category,
        status,
        i % 2 ? "120.01" : "-87.20",
        "12345678",
      ].join(","),
    )
  }
  await upload(page, rows.join("\n"))
  await expect(page.getByText("Imported 100000 rows. 0 rows skipped.")).toBeVisible({
    timeout: 20000,
  })
  await page.getByRole("link", { name: "Overview" }).click()
  await page.getByRole("button", { name: "Rent", exact: true }).waitFor()
  const timings = await page.evaluate(async () => {
    async function measure(action: () => void, count: number) {
      const start = performance.now()
      action()
      while (
        document.querySelector('[role="status"]')?.textContent !== count + " transactions" ||
        !document.querySelector("tbody td")?.textContent?.includes("2026-01-05") ||
        document.querySelector("table")?.getAttribute("aria-rowcount") !== String(count + 1)
      ) {
        if (performance.now() - start > 1000) throw new Error("Results did not update")
        await new Promise(requestAnimationFrame)
      }
      await new Promise(requestAnimationFrame)
      return performance.now() - start
    }
    const category = await measure(
      () => document.querySelector<HTMLButtonElement>(".spending button")!.click(),
      50000,
    )
    const search = await measure(() => {
      const input = document.querySelector<HTMLInputElement>('input[type="search"]')!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "payment 1",
      )
      input.dispatchEvent(new Event("input", { bubbles: true }))
    }, 5555)
    const status = await measure(() => {
      const select = document.querySelectorAll("select")[1]
      select.value = "Pending"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    }, 1853)
    return { category, search, status }
  })
  console.log("Milliseconds", timings)
  await page.getByRole("button", { name: "Clear filters" }).click()
  await expect(page.getByText("100000 transactions")).toBeVisible()
  const first = page.getByRole("table", { name: "Transactions" }).getByRole("row").nth(1)
  await expect(first).toContainText("Payment 0")
  const amount = page.getByRole("columnheader", { name: "Amount" })
  await amount.click()
  await expect(amount).toHaveAttribute("aria-sort", "ascending")
  await expect(page.getByText("Sorting…")).toHaveCount(0)
  const start = performance.now()
  await amount.click()
  await expect(first.getByRole("cell").nth(1).locator("small")).toHaveText("1")
  await expect(first).toContainText("$120.01")
  console.log("Amount sort with ID ties, milliseconds", performance.now() - start)
  for (const elapsed of Object.values(timings)) expect(elapsed).toBeLessThan(100)
})
