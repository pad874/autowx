declare module 'screenshot-desktop' {
  interface ScreenshotOptions {
    filename?: string
    format?: 'jpg' | 'png'
    screen?: string | number
  }

  function screenshot(options?: ScreenshotOptions): Promise<Buffer>

  export = screenshot
}
