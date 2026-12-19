param(
    [ValidateSet('Probe', 'Reconnect', 'WechatLogin')]
    [string]$Mode = 'Probe'
)

# Windows PowerShell 5.1 reads a UTF-8 script without a BOM as ANSI, so all
# Chinese window/button names are kept as UTF-8 base64 and decoded at runtime.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

if (-not ('MoectDigestNative' -as [type])) {
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class MoectDigestNative {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", SetLastError = true)] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);

  // Moect's toolbar is right-anchored. The reconnect glyph is 413 px from the
  // right edge of the window and 40 px from its top at the default layout.
  static void LeftClick() {
    mouse_event(0x0001, 0, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(50);
    mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(80);
    mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
  }

  static string ClickAt(IntPtr hWnd, int x, int y, int settleMs) {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch {}
    POINT old; GetCursorPos(out old);
    IntPtr oldFg = GetForegroundWindow();
    bool foreground = false;
    bool moved = false;
    bool clicked = false;
    int error = 0;
    POINT at = new POINT();
    try {
      uint fgPid;
      uint fgThread = GetWindowThreadProcessId(oldFg, out fgPid);
      uint myThread = GetCurrentThreadId();
      AttachThreadInput(myThread, fgThread, true);
      ShowWindow(hWnd, 9);
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
      AttachThreadInput(myThread, fgThread, false);
      System.Threading.Thread.Sleep(450);
      foreground = GetForegroundWindow() == hWnd;
      if (!foreground) {
        SetForegroundWindow(hWnd);
        System.Threading.Thread.Sleep(300);
        foreground = GetForegroundWindow() == hWnd;
      }
      if (foreground) {
        moved = SetCursorPos(x, y);
        error = moved ? 0 : Marshal.GetLastWin32Error();
        System.Threading.Thread.Sleep(220);
        GetCursorPos(out at);
        if (moved && at.X == x && at.Y == y) {
          LeftClick();
          clicked = true;
          System.Threading.Thread.Sleep(settleMs);
        }
      }
    } finally {
      try { SetCursorPos(old.X, old.Y); } catch {}
      if (oldFg != IntPtr.Zero && oldFg != hWnd) {
        try { SetForegroundWindow(oldFg); } catch {}
      }
    }
    return string.Format("fg={0} moved={1} at={2},{3} clicked={4} error={5}", foreground, moved, at.X, at.Y, clicked, error);
  }

  public static string Click(IntPtr hWnd, int x, int y, int navX, int navY) {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch {}
    POINT old; GetCursorPos(out old);
    IntPtr oldFg = GetForegroundWindow();
    bool foreground = false;
    bool moved = false;
    bool clicked = false;
    int error = 0;
    POINT at = new POINT();
    try {
      uint fgPid;
      uint fgThread = GetWindowThreadProcessId(oldFg, out fgPid);
      uint myThread = GetCurrentThreadId();
      AttachThreadInput(myThread, fgThread, true);
      ShowWindow(hWnd, 9);
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
      AttachThreadInput(myThread, fgThread, false);
      System.Threading.Thread.Sleep(450);
      foreground = GetForegroundWindow() == hWnd;
      if (!foreground) {
        SetForegroundWindow(hWnd);
        System.Threading.Thread.Sleep(300);
        foreground = GetForegroundWindow() == hWnd;
      }
      if (foreground) {
        // First select the "Sessions" nav item. Moect only shows the reconnect
        // glyph on that tab; clicking the already-selected item is harmless.
        moved = SetCursorPos(navX, navY);
        error = Marshal.GetLastWin32Error();
        System.Threading.Thread.Sleep(220);
        GetCursorPos(out at);
        if (moved && at.X == navX && at.Y == navY) {
          LeftClick();
          System.Threading.Thread.Sleep(650);
          moved = SetCursorPos(x, y);
          error = moved ? 0 : Marshal.GetLastWin32Error();
          System.Threading.Thread.Sleep(220);
          GetCursorPos(out at);
          if (moved && at.X == x && at.Y == y) {
            LeftClick();
            clicked = true;
            System.Threading.Thread.Sleep(1100);
          }
        }
      }
    } finally {
      try { SetCursorPos(old.X, old.Y); } catch {}
      if (oldFg != IntPtr.Zero && oldFg != hWnd) {
        try { SetForegroundWindow(oldFg); } catch {}
      }
    }
    return string.Format("fg={0} moved={1} at={2},{3} clicked={4} error={5}", foreground, moved, at.X, at.Y, clicked, error);
  }

  // Used only as a fallback when WeChat's custom login button ignores UIA invoke.
  public static string ClickButton(IntPtr hWnd, int x, int y) {
    return ClickAt(hWnd, x, y, 250);
  }
}
"@
}

function Decode-Utf8Base64([string]$Value) {
    return [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Value))
}

$moectTitle = Decode-Utf8Base64 'TW9lY3Qgwrcg6IGK5aSp6K6w5b2V5b2S5qGj'
$wechatTitles = @(
    (Decode-Utf8Base64 '5b6u5L+h'),
    'WeChat',
    'Weixin'
)
$enterWechatLabel = Decode-Utf8Base64 '6L+b5YWl5b6u5L+h'
$knownLabel = Decode-Utf8Base64 '5oiR55+l6YGT5LqG'
$alreadyLoggedInText = Decode-Utf8Base64 '6K+l6LSm5Y+35bey55m75b2V'

function Invoke-UiaButton {
    param($Element)
    try {
        $pattern = $Element.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
        if ($null -eq $pattern) { return $false }
        $pattern.Invoke()
        return $true
    } catch {
        return $false
    }
}

function Click-UiaButton {
    param($Element, $OwnerWindow)
    try {
        $rect = $Element.Current.BoundingRectangle
        if ($rect.IsEmpty) { return 'empty-rect' }
        $x = [int]($rect.Left + $rect.Width / 2)
        $y = [int]($rect.Top + $rect.Height / 2)
        $hwnd = [IntPtr]$OwnerWindow.Current.NativeWindowHandle
        return [MoectDigestNative]::ClickButton($hwnd, $x, $y)
    } catch {
        return ('click-error: ' + $_.Exception.Message)
    }
}

function Get-WechatAutomation {
    $root = [System.Windows.Automation.AutomationElement]::RootElement
    $windows = $root.FindAll(
        [System.Windows.Automation.TreeScope]::Children,
        [System.Windows.Automation.Condition]::TrueCondition
    )
    $moectWindow = $null
    $foundWindows = @()
    foreach ($window in $windows) {
        try { $name = $window.Current.Name } catch { continue }
        if ($name -eq $moectTitle) { $moectWindow = $window }
        if ($wechatTitles -contains $name) { $foundWindows += $window }
    }

    $ready = $false
    $autoButton = $null
    $autoWindow = $null
    $entering = $false
    $qrLogin = $false
    $alreadyLoggedIn = $false
    $dismissButton = $null
    $noticeWindow = $null

    foreach ($window in $foundWindows) {
        $isMain = $false
        try {
            if ($window.Current.ClassName -eq 'mmui::MainWindow') { $isMain = $true }
        } catch {}
        if (-not $isMain) {
            try {
                $condition = New-Object System.Windows.Automation.PropertyCondition(
                    [System.Windows.Automation.AutomationElement]::AutomationIdProperty, 'MainView'
                )
                $mainNode = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
                if ($null -ne $mainNode) { $isMain = $true }
            } catch {}
        }
        if ($isMain) {
            $ready = $true
            continue
        }

        $descendants = $null
        try {
            $descendants = $window.FindAll(
                [System.Windows.Automation.TreeScope]::Descendants,
                [System.Windows.Automation.Condition]::TrueCondition
            )
        } catch { continue }
        foreach ($element in $descendants) {
            try { $current = $element.Current } catch { continue }
            $aid = $current.AutomationId
            $name = $current.Name
            if ($aid -eq 'login_layout_.login_step_layout.entering_step_layout') { $entering = $true }
            if ($aid -eq 'login_layout_.qrcode_layout') { $qrLogin = $true }
            if ($name -eq $alreadyLoggedInText) {
                $alreadyLoggedIn = $true
                $noticeWindow = $window
            }
            if ($current.ControlType -eq [System.Windows.Automation.ControlType]::Button) {
                if ($name -eq $enterWechatLabel -and $current.IsEnabled -and -not $current.IsOffscreen -and $null -eq $autoButton) {
                    $autoButton = $element
                    $autoWindow = $window
                }
                if ($name -eq $knownLabel -and $current.IsEnabled -and -not $current.IsOffscreen) {
                    $dismissButton = $element
                    $noticeWindow = $window
                }
            }
        }
    }

    $loginState = 'absent'
    if ($foundWindows.Count -gt 0) {
        if ($alreadyLoggedIn) { $loginState = 'notice' }
        elseif ($ready) { $loginState = 'ready' }
        elseif ($null -ne $autoButton) { $loginState = 'auto_login' }
        elseif ($entering) { $loginState = 'entering' }
        elseif ($qrLogin) { $loginState = 'qr_login' }
        else { $loginState = 'needs_user' }
    }

    return @{
        moectWindow = $moectWindow
        wechatWindow = ($foundWindows.Count -gt 0)
        ready = $ready
        autoButton = $autoButton
        autoWindow = $autoWindow
        autoLogin = ($null -ne $autoButton)
        entering = $entering
        qrLogin = $qrLogin
        alreadyLoggedIn = $alreadyLoggedIn
        dismissButton = $dismissButton
        noticeWindow = $noticeWindow
        loginState = $loginState
    }
}

$ui = Get-WechatAutomation

if ($Mode -eq 'Probe') {
    $state = [ordered]@{
        ok = $true
        moectWindow = ($null -ne $ui.moectWindow)
        wechatWindow = $ui.wechatWindow
        wechatReady = $ui.ready
        wechatAutoLogin = $ui.autoLogin
        wechatEntering = $ui.entering
        wechatQrLogin = $ui.qrLogin
        wechatAlreadyLoggedInNotice = $ui.alreadyLoggedIn
        wechatLoginState = $ui.loginState
    }
    $state | ConvertTo-Json -Compress
    exit 0
}

if ($Mode -eq 'WechatLogin') {
    # Only two controls are ever pressed in WeChat: the direct "Enter WeChat"
    # confirmation and the "Got it" notice produced when a login already exists.
    # QR-code / phone-verification screens are never operated or bypassed.
    if ($ui.alreadyLoggedIn) {
        if ($null -eq $ui.dismissButton) {
            @{ ok = $false; action = 'notice_button_missing'; state = $ui.loginState } | ConvertTo-Json -Compress
            exit 0
        }
        $method = 'uia-invoke'
        $ok = Invoke-UiaButton -Element $ui.dismissButton
        $details = ''
        if (-not $ok) {
            $details = Click-UiaButton -Element $ui.dismissButton -OwnerWindow $ui.noticeWindow
            $method = 'native-click'
            $ok = ($details -match 'clicked=True')
        } else {
            Start-Sleep -Milliseconds 450
            $after = Get-WechatAutomation
            if ($after.alreadyLoggedIn -and $null -ne $after.dismissButton) {
                $details = Click-UiaButton -Element $after.dismissButton -OwnerWindow $after.noticeWindow
                if ($details -match 'clicked=True') { $method = 'uia-invoke+native-click' }
            }
        }
        @{ ok = [bool]$ok; action = 'dismissed_notice'; method = $method; details = $details } | ConvertTo-Json -Compress
        exit 0
    }
    if ($ui.ready) {
        @{ ok = $true; action = 'already_ready' } | ConvertTo-Json -Compress
        exit 0
    }
    if ($ui.autoLogin -and $null -ne $ui.autoButton) {
        $method = 'uia-invoke'
        $ok = Invoke-UiaButton -Element $ui.autoButton
        $details = ''
        if (-not $ok) {
            $details = Click-UiaButton -Element $ui.autoButton -OwnerWindow $ui.autoWindow
            $method = 'native-click'
            $ok = ($details -match 'clicked=True')
        } else {
            Start-Sleep -Milliseconds 650
            $after = Get-WechatAutomation
            if ($after.autoLogin -and -not $after.ready -and -not $after.alreadyLoggedIn -and -not $after.entering) {
                $details = Click-UiaButton -Element $after.autoButton -OwnerWindow $after.autoWindow
                if ($details -match 'clicked=True') { $method = 'uia-invoke+native-click' }
            }
        }
        @{ ok = [bool]$ok; action = 'clicked_enter_wechat'; method = $method; details = $details } | ConvertTo-Json -Compress
        exit 0
    }
    @{ ok = $false; action = 'no_direct_login'; state = $ui.loginState } | ConvertTo-Json -Compress
    exit 0
}

if ($null -eq $ui.moectWindow) {
    @{ ok = $false; error = 'Moect window was not found' } | ConvertTo-Json -Compress
    exit 0
}

$moectWindow = $ui.moectWindow
$hwnd = [IntPtr]$moectWindow.Current.NativeWindowHandle
$rect = New-Object MoectDigestNative+RECT
[MoectDigestNative]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
$width = $rect.Right - $rect.Left
$height = $rect.Bottom - $rect.Top
$clickX = $rect.Left + $width - 413
$clickY = $rect.Top + 40
$navX = $rect.Left + 130
$navY = $rect.Top + 139
$details = [MoectDigestNative]::Click($hwnd, $clickX, $clickY, $navX, $navY)
$result = [ordered]@{
    ok = $true
    hwnd = $hwnd.ToInt64()
    windowWidth = $width
    windowHeight = $height
    clickX = $clickX
    clickY = $clickY
    navX = $navX
    navY = $navY
    details = $details
}
$result | ConvertTo-Json -Compress
