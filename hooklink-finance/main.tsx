import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { useAsync, useEventListener, useMediaQuery } from "@koiwu/react-hooklink"
import { Field, Pagination, Switch } from "@koiwu/react-hooklink-ui/forms"
import "@koiwu/react-hooklink-ui/forms.css"
import "./style.css"
import { header, sample, problemPageSize, request, type Ledger, type Problem } from "./ledger"
import { Transactions } from "./Transactions"

const Overview = lazy(() => import("./Overview"))
const pages = ["Overview", "Transactions", "Import"] as const
type Page = (typeof pages)[number]
function route() {
  return pages.find((name) => location.hash === "#" + name) ?? "Overview"
}

function SkippedRows({ ledger }: { ledger: Ledger }) {
  const [page, setPage] = useState(1)
  const { data, error, loading } = useAsync(
    (signal) =>
      page === 1
        ? Promise.resolve(ledger.firstProblems)
        : request<Problem[]>(ledger.worker, { page }, signal),
    [ledger, page],
  )
  const problems = page === 1 ? ledger.firstProblems : data
  const first = (page - 1) * problemPageSize + 1
  return (
    <>
      <div className="scroll">
        <table aria-label="Skipped rows" aria-busy={loading && page !== 1}>
          <thead>
            <tr>
              <th>Line</th>
              <th>Field</th>
              <th>Problem</th>
            </tr>
          </thead>
          <tbody>
            {problems?.map(({ line, field, problem }) => (
              <tr key={line + field}>
                <td>{line}</td>
                <td>{field}</td>
                <td>{problem}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error ? (
        <p role="alert">Unable to load this page.</p>
      ) : (
        problems &&
        ledger.problemCount > problemPageSize && (
          <p aria-live="polite">
            Problems {first}–{first + problems.length - 1} of {ledger.problemCount}
          </p>
        )
      )}
      <Pagination
        page={page}
        pageCount={Math.ceil(ledger.problemCount / problemPageSize)}
        label="Skipped rows pages"
        onPageChange={setPage}
      />
    </>
  )
}

function App() {
  const [page, setPage] = useState(route)
  const [category, setCategory] = useState("")
  const [ledger, setLedger] = useState<Ledger>()
  const [imported, setImported] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [choice, setChoice] = useState<boolean>()
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)", false)
  const dark = choice ?? systemDark
  const heading = useRef<HTMLHeadingElement>(null)
  const worker = useRef<Worker | null>(null)

  function navigate(next: Page, selectedCategory = "") {
    setError("")
    setPage(next)
    setCategory(selectedCategory)
  }

  useEventListener("hashchange", () => navigate(route()))
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light"
  }, [dark])
  useLayoutEffect(() => {
    document.title = page + " | Hooklink Finance"
    heading.current?.focus()
    window.scrollTo(0, 0)
  }, [page])

  function load(file: File, demo = false) {
    worker.current?.terminate()
    setBusy(true)
    setError("")
    const task = new Worker(new URL("./import.worker.ts", import.meta.url), { type: "module" })
    worker.current = task
    function finish(result: Omit<Ledger, "worker"> | { error: string }) {
      if (task !== worker.current) return
      task.onmessage = null
      task.onerror = null
      worker.current = null
      setBusy(false)
      if ("error" in result) {
        task.terminate()
        setError(result.error)
      } else {
        ledger?.worker.terminate()
        setLedger({ ...result, worker: task })
        setImported(!demo)
        setCategory("")
        if (demo) location.hash = "Overview"
      }
    }
    task.onerror = () => finish({ error: "Unable to read this file." })
    task.onmessage = (event) => finish(event.data)
    task.postMessage(file)
  }

  const empty = !ledger?.entries.length
  return (
    <>
      <header>
        <div className="wrap bar">
          <div className="brand">
            <span aria-hidden="true" className="mark">
              <i />
              <i />
              <i />
            </span>
            Hooklink <b>Finance</b>
          </div>
          <nav aria-label="Main">
            {pages.map((name) => (
              <a key={name} href={"#" + name} aria-current={page === name ? "page" : undefined}>
                {name}
              </a>
            ))}
          </nav>
          <Switch
            label="Dark theme"
            checked={dark}
            onChange={(e) => setChoice(e.target.checked)}
          />
        </div>
      </header>
      <main className="wrap">
        <div className="title">
          <h1 ref={heading} tabIndex={-1}>
            {page}
          </h1>
          {page !== "Import" && !empty && (
            <a className="button primary" href="#Import">
              Import CSV
            </a>
          )}
        </div>
        {busy && <p role="status">Importing…</p>}
        {error && <p role="alert">{error}</p>}
        {page === "Import" ? (
          <section className="panel importer">
            <h2>Replace transactions</h2>
            <p>
              Choose a CSV file to replace the current ledger. Each transaction needs a unique
              ID.
            </p>
            <Field label="CSV file" disabled={busy}>
              {(control) => (
                <input
                  {...control}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) load(file)
                    event.target.value = ""
                  }}
                />
              )}
            </Field>
            <p>Use this header in the first row.</p>
            <code>{header}</code>
            {!busy && !error && imported && ledger && (
              <p role="status">
                Imported {ledger.entries.length} rows. {ledger.skipped} rows skipped.
              </p>
            )}
            {!busy && !error && !!ledger?.problemCount && <SkippedRows ledger={ledger} />}
          </section>
        ) : empty ? (
          <section className="panel empty">
            <span aria-hidden="true" className="mark">
              <i />
              <i />
              <i />
            </span>
            <h2>No transactions yet</h2>
            <p>Import a CSV file or explore 1,200 sample transactions.</p>
            <div className="buttons">
              <a href="#Import" className="button primary">
                Import CSV
              </a>
              <button disabled={busy} onClick={() => load(sample(), true)}>
                Load sample data
              </button>
            </div>
          </section>
        ) : page === "Overview" ? (
          <Suspense fallback={<p role="status">Loading…</p>}>
            <Overview
              ledger={ledger}
              choose={(name) => {
                navigate("Transactions", name)
                history.pushState(null, "", "#Transactions")
              }}
            />
          </Suspense>
        ) : (
          <Transactions ledger={ledger} category={category} />
        )}
      </main>
    </>
  )
}
createRoot(document.getElementById("root")!).render(<App />)
