import { Builder, Browser } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';

// Base URL of the running SafeHer web app. Override with BASE_URL env var.
export const BASE_URL = process.env.BASE_URL || 'http://localhost:5000';

// Build a headless Chrome driver. Selenium Manager auto-resolves a matching
// chromedriver for whatever Chrome is installed (local and CI alike).
export async function buildDriver() {
  const options = new chrome.Options();
  options.addArguments(
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--window-size=1366,900'
  );
  // Return as soon as the DOM is ready instead of waiting for every CDN image.
  options.setPageLoadStrategy('eager');
  const chromeBin = process.env.CHROME_BIN;
  if (chromeBin) options.setChromeBinaryPath(chromeBin);

  return await new Builder()
    .forBrowser(Browser.CHROME)
    .setChromeOptions(options)
    .build();
}
