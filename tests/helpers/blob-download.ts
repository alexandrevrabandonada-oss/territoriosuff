import type { Page } from "@playwright/test";

export type CapturedBlobDownload = {
  filename: string;
  href: string;
  mimeType: string;
  text: string;
};

export async function captureBlobDownloads(page: Page) {
  await page.addInitScript(() => {
    type Capture = { blob: Blob; filename: string; href: string };
    type CaptureWindow = Window & { __semerBlobDownloads?: Capture[] };
    const captureWindow = window as CaptureWindow;
    captureWindow.__semerBlobDownloads = [];
    const createObjectUrl = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (object) => {
      const href = createObjectUrl(object);
      if (object instanceof Blob) captureWindow.__semerBlobDownloads?.push({ blob: object, filename: "", href });
      return href;
    };
    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      const capture = captureWindow.__semerBlobDownloads?.at(-1);
      if (this.download && this.href.startsWith("blob:") && capture) {
        capture.filename = this.download;
        return;
      }
      nativeClick.call(this);
    };
  });
}

export async function latestBlobDownload(page: Page): Promise<CapturedBlobDownload> {
  return page.evaluate(async () => {
    type Capture = { blob: Blob; filename: string; href: string };
    type CaptureWindow = Window & { __semerBlobDownloads?: Capture[] };
    const capture = (window as CaptureWindow).__semerBlobDownloads?.at(-1);
    if (!capture) throw new Error("The application did not create a downloadable Blob");
    return {
      filename: capture.filename,
      href: capture.href,
      mimeType: capture.blob.type,
      text: await capture.blob.text(),
    };
  });
}
