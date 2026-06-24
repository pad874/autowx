import { execFile } from 'child_process'
import { BrowserWindow, screen } from 'electron'
import { CONVERSATION_ITEM_HEIGHT, CONVERSATION_LIST_TOP_OFFSET } from '../shared/constants'

const WECHAT_CLASSES = ['WeChatMainWndForPC', 'Qt51514QWindowIcon', 'Qt5156QWindowIcon']
const WECHAT_PROCESS_NAMES = ['Weixin', 'WeChat']

function powershell(script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const wrappedScript = `
      $ProgressPreference = 'SilentlyContinue'
      ${script}
    `
    const encoded = Buffer.from(wrappedScript, 'utf16le').toString('base64')
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { timeout: 8000 },
      (err, stdout, stderr) => {
        if (err) reject(new Error(stderr.trim() || err.message))
        else resolve(stdout.trim())
      }
    )
  })
}

export interface WinRect {
  x: number
  y: number
  width: number
  height: number
}

export interface LocatedWechatWindow {
  hwnd: string
  title: string
  rect: WinRect
  dpiScale: number
}

function buildWinApiScript(): string {
  return `
    Add-Type -AssemblyName System.Windows.Forms

    Add-Type @"
    using System;
    using System.Runtime.InteropServices;
    using System.Text;
    public class WinApi {
      [DllImport("user32.dll", SetLastError = true)]
      public static extern IntPtr FindWindow(string lpClassName, IntPtr lpWindowName);

      [DllImport("user32.dll")]
      public static extern IntPtr GetForegroundWindow();

      [DllImport("user32.dll")]
      public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

      [DllImport("user32.dll")]
      public static extern bool IsWindowVisible(IntPtr hWnd);

      [DllImport("user32.dll")]
      public static extern bool IsIconic(IntPtr hWnd);

      [DllImport("user32.dll")]
      public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

      [DllImport("user32.dll")]
      public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

      [DllImport("user32.dll")]
      public static extern bool SetForegroundWindow(IntPtr hWnd);

      [DllImport("user32.dll")]
      public static extern bool SetCursorPos(int X, int Y);

      [DllImport("user32.dll")]
      public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

      [DllImport("user32.dll")]
      public static extern uint GetDpiForWindow(IntPtr hWnd);

      [DllImport("user32.dll", CharSet = CharSet.Unicode)]
      public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

      [DllImport("user32.dll", CharSet = CharSet.Unicode)]
      public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

      [DllImport("user32.dll")]
      public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

      [StructLayout(LayoutKind.Sequential)]
      public struct RECT { public int Left, Top, Right, Bottom; }
    }
"@
  `
}

function buildWindowOutputScript(hwndExpression: string): string {
  return `
    $hwnd = ${hwndExpression}
    if ($hwnd -eq [IntPtr]::Zero) {
      Write-Output "NOTFOUND"
      exit
    }

    if ([WinApi]::IsIconic($hwnd)) {
      [void][WinApi]::ShowWindow($hwnd, 9)
      Start-Sleep -Milliseconds 300
    }

    if (-not [WinApi]::IsWindowVisible($hwnd)) {
      Write-Output "NOTFOUND"
      exit
    }

    $rect = New-Object WinApi+RECT
    [void][WinApi]::GetWindowRect($hwnd, [ref]$rect)
    $width = $rect.Right - $rect.Left
    $height = $rect.Bottom - $rect.Top
    if ($width -lt 280 -or $height -lt 220) {
      Write-Output "NOTFOUND"
      exit
    }

    $dpi = [WinApi]::GetDpiForWindow($hwnd)
    $scale = $dpi / 96.0

    $titleBuilder = New-Object System.Text.StringBuilder 512
    [void][WinApi]::GetWindowText($hwnd, $titleBuilder, $titleBuilder.Capacity)
    $title = $titleBuilder.ToString().Replace("|", " ")
    $titleBase64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($title))

    Write-Output "$hwnd|$titleBase64|$($rect.Left)|$($rect.Top)|$($rect.Right)|$($rect.Bottom)|$scale"
  `
}

function decodeUtf8Base64(value: string): string {
  if (!value) return ''

  try {
    return Buffer.from(value, 'base64').toString('utf8')
  } catch {
    return value
  }
}

function buildFindWechatScript(): string {
  const classes = WECHAT_CLASSES.map((name) => `"${name}"`).join(', ')
  const processes = WECHAT_PROCESS_NAMES.map((name) => `"${name}"`).join(', ')

  return `
    ${buildWinApiScript()}

    $candidates = New-Object System.Collections.Generic.List[System.IntPtr]

    foreach ($className in @(${classes})) {
      $hwnd = [WinApi]::FindWindow($className, [IntPtr]::Zero)
      if ($hwnd -ne [IntPtr]::Zero) {
        $candidates.Add($hwnd)
      }
    }

    foreach ($processName in @(${processes})) {
      Get-Process -Name $processName -ErrorAction SilentlyContinue |
        Where-Object { $_.MainWindowHandle -ne 0 } |
        ForEach-Object { $candidates.Add($_.MainWindowHandle) }
    }

    $seen = @{}
    foreach ($candidate in $candidates) {
      $key = $candidate.ToInt64().ToString()
      if ($seen.ContainsKey($key)) { continue }
      $seen[$key] = $true

      $hwnd = $candidate
      ${buildWindowOutputScript('$hwnd')}
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      if ($?) { exit }
    }

    Write-Output "NOTFOUND"
  `
}

function buildFindForegroundWechatScript(): string {
  const classes = WECHAT_CLASSES.map((name) => `"${name}"`).join(', ')
  const processes = WECHAT_PROCESS_NAMES.map((name) => `"${name}"`).join(', ')

  return `
    ${buildWinApiScript()}

    $hwnd = [WinApi]::GetForegroundWindow()
    if ($hwnd -eq [IntPtr]::Zero) {
      Write-Output "NOTFOUND"
      exit
    }

    $classBuilder = New-Object System.Text.StringBuilder 256
    [void][WinApi]::GetClassName($hwnd, $classBuilder, $classBuilder.Capacity)
    $className = $classBuilder.ToString()

    [uint32]$processId = 0
    [void][WinApi]::GetWindowThreadProcessId($hwnd, [ref]$processId)
    $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
    $processName = if ($process) { $process.ProcessName } else { "" }

    if ((@(${classes}) -notcontains $className) -and (@(${processes}) -notcontains $processName)) {
      Write-Output "NOTFOUND"
      exit
    }

    ${buildWindowOutputScript('$hwnd')}
  `
}

function parseLocatedWechatWindow(output: string): LocatedWechatWindow | null {
  if (!output || output.includes('NOTFOUND')) return null

  const parts = output.split('|')
  if (parts.length < 7) return null

  const [, titleBase64, left, top, right, bottom, scale] = parts
  return {
    hwnd: parts[0],
    title: decodeUtf8Base64(titleBase64),
    rect: {
      x: parseInt(left, 10),
      y: parseInt(top, 10),
      width: parseInt(right, 10) - parseInt(left, 10),
      height: parseInt(bottom, 10) - parseInt(top, 10),
    },
    dpiScale: parseFloat(scale),
  }
}

export async function findWechatWindow(): Promise<LocatedWechatWindow | null> {
  const output = await powershell(buildFindWechatScript())
  return parseLocatedWechatWindow(output)
}

export async function findForegroundWechatWindow(): Promise<LocatedWechatWindow | null> {
  const output = await powershell(buildFindForegroundWechatScript())
  return parseLocatedWechatWindow(output)
}

export async function handleGetWechatWindowInfo() {
  const result = await findWechatWindow()
  if (!result) return null
  return {
    hwnd: parseInt(result.hwnd, 10),
    ...result.rect,
    dpiScale: result.dpiScale,
  }
}

export async function handleAlignWechat(): Promise<void> {
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize
  const halfWidth = Math.floor(screenWidth / 2)

  const found = await findWechatWindow()
  if (found) {
    const ps = `
      ${buildWinApiScript()}

      $hwnd = [IntPtr]${found.hwnd}
      [void][WinApi]::ShowWindow($hwnd, 9)
      Start-Sleep -Milliseconds 200
      [void][WinApi]::SetWindowPos($hwnd, [IntPtr]::Zero, 0, 0, ${halfWidth}, ${screenHeight}, 0x0040)
    `
    await powershell(ps)
  }

  const windows = BrowserWindow.getAllWindows()
  if (windows.length > 0) {
    windows[0].setPosition(halfWidth, 0)
    windows[0].setSize(halfWidth, screenHeight)
  }
}

export async function clickWechatConversation(index: number): Promise<void> {
  const found = await findWechatWindow()
  if (!found) throw new Error('未找到微信窗口，无法点击会话')

  const safeIndex = Math.max(0, Math.floor(index))
  const itemHeight = Math.round(CONVERSATION_ITEM_HEIGHT * found.dpiScale)
  const listTop = found.rect.y + Math.round(CONVERSATION_LIST_TOP_OFFSET * found.dpiScale)
  const clickX = found.rect.x + Math.round(found.rect.width * 0.17)
  const clickY = listTop + safeIndex * itemHeight + Math.round(itemHeight * 0.45)

  const ps = `
    ${buildWinApiScript()}

    $hwnd = [IntPtr]${found.hwnd}
    [void][WinApi]::ShowWindow($hwnd, 9)
    [void][WinApi]::SetForegroundWindow($hwnd)
    Start-Sleep -Milliseconds 120
    [void][WinApi]::SetCursorPos(${clickX}, ${clickY})
    Start-Sleep -Milliseconds 40
    [WinApi]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 30
    [WinApi]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 250
  `

  await powershell(ps)
}
