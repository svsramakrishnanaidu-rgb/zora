/**
 * Shared headless Chromium launcher for grading.
 *
 * Serverless hosts such as Vercel do not ship a Chromium binary in the
 * Playwright cache. In that case we use the bundled @sparticuz/chromium build
 * through playwright-core. Locally we use the normal Playwright browser.
 *
 * One browser process is cached per server instance to avoid cold-start cost.
 * Every submission still gets a fresh browser context, and the cached browser
 * is closed after a short idle period so it does not hold memory forever.
 */
type Browser = import("playwright-core").Browser;
type BrowserContext = import("playwright-core").BrowserContext;
type BrowserContextOptions = import("playwright-core").BrowserContextOptions;
type Page = import("playwright-core").Page;

const CACHE_KEY = Symbol.for("zora.grading.browser.v1");
const IDLE_MS = 20000;

type CacheShape = {
  promise: Promise<Browser> | null;
  idle: ReturnType<typeof setTimeout> | null;
};

function cache(): CacheShape {
  const holder = globalThis as unknown as Record<symbol, CacheShape | undefined>;
  if (!holder[CACHE_KEY]) holder[CACHE_KEY] = { promise: null, idle: null };
  return holder[CACHE_KEY] as CacheShape;
}

async function dynamicImport<T>(name: string): Promise<T> {
  const dynamicImport = new Function("specifier", "return import(specifier);") as (specifier: string) => Promise<T>;
  return dynamicImport(name);
}

export function isServerlessBrowserHost(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.AWS_EXECUTION_ENV ||
      process.env.NETLIFY,
  );
}

export function chromiumRuntimeKind(): "sparticuz" | "playwright" {
  return isServerlessBrowserHost() ? "sparticuz" : "playwright";
}

async function createBrowser(): Promise<Browser> {
  if (isServerlessBrowserHost()) {
    const playwright = await dynamicImport<typeof import("playwright-core")>("playwright-core");
    const chromiumModule = await dynamicImport<{ default?: unknown; executablePath?: unknown; args?: unknown }>("@sparticuz/chromium");
    const chromium = (chromiumModule.default ?? chromiumModule) as {
      executablePath: () => Promise<string>;
      args: string[];
    };
    const executablePath = await chromium.executablePath();
    const args = [...(chromium.args ?? []), "--disable-dev-shm-usage", "--hide-scrollbars"];
    return playwright.chromium.launch({
      args,
      executablePath,
      headless: true,
      timeout: 45000,
    });
  }
  const playwright = await dynamicImport<typeof import("playwright")>("playwright");
  try {
    return await playwright.chromium.launch({ headless: true, timeout: 30000 });
  } catch {
    return await playwright.chromium.launch({ channel: "chrome", headless: true, timeout: 30000 });
  }
}

function armIdleClose(): void {
  const entry = cache();
  if (entry.idle) clearTimeout(entry.idle);
  entry.idle = setTimeout(() => {
    void closeGradingBrowser();
  }, IDLE_MS);
  // Do not keep a Node process alive only for the idle timer.
  (entry.idle as unknown as { unref?: () => void }).unref?.();
}

/** Returns the cached browser, launching it on first use. */
export async function getGradingBrowser(): Promise<Browser> {
  const entry = cache();
  if (entry.promise) {
    try {
      const existing = await entry.promise;
      if (existing.isConnected()) {
        armIdleClose();
        return existing;
      }
    } catch {
      /* retry below */
    }
    entry.promise = null;
  }
  const pending = createBrowser();
  entry.promise = pending;
  try {
    const browser = await pending;
    browser.on("disconnected", () => {
      if (entry.promise === pending) entry.promise = null;
    });
    armIdleClose();
    return browser;
  } catch (error) {
    if (entry.promise === pending) entry.promise = null;
    throw error;
  }
}

/** Closes the cached browser. Called on idle and by the health check. */
export async function closeGradingBrowser(): Promise<void> {
  const entry = cache();
  if (entry.idle) {
    clearTimeout(entry.idle);
    entry.idle = null;
  }
  const pending = entry.promise;
  entry.promise = null;
  if (!pending) return;
  try {
    const browser = await pending;
    await browser.close();
  } catch {
    /* already closed or failed to start */
  }
}

function looksDisconnected(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /target closed|browser has been closed|target page, context or browser has been closed|disconnected|browser closed|crash/i.test(
    message,
  );
}

/**
 * Runs work in a fresh isolated context. Every context blocks all network
 * requests, is closed after the submission, and a crashed/disconnected
 * browser is replaced once and the submission retried.
 */
export async function withIsolatedPage<T>(
  options: BrowserContextOptions,
  work: (page: Page, context: BrowserContext) => Promise<T>,
): Promise<T> {
  let lastError: unknown = new Error("The browser could not start.");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const browser = await getGradingBrowser();
    let context: BrowserContext | null = null;
    try {
      context = await browser.newContext(options);
      await context.route("**/*", (route) => route.abort());
      const page = await context.newPage();
      return await work(page, context);
    } catch (error) {
      lastError = error;
      const retryable = !browser.isConnected() || looksDisconnected(error);
      if (attempt === 0 && retryable) {
        await closeGradingBrowser();
        continue;
      }
      throw error;
    } finally {
      await context?.close().catch(() => undefined);
    }
  }
  throw lastError;
}
