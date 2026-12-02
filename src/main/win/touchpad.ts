// Windows Precision Touchpad finger-count tracking via Raw Input (WM_INPUT)
// and hid.dll (HidP_GetUsageValue for Digitizer Contact Count 0x0D/0x54).
// Uses koffi (no native C++ addon to compile). Passively observes HID reports
// without altering Chromium's own scrolling or DirectManipulation pipeline.

import { createRequire } from 'node:module'
import type { BaseWindow } from 'electron'

const nodeRequire = createRequire(import.meta.url)

const WM_INPUT = 0x00ff
const RIM_TYPEHID = 2
const RID_INPUT = 0x10000003
const RIDI_PREPARSEDDATA = 0x20000005
const RIDEV_INPUTSINK = 0x00000100
const RIDEV_REMOVE = 0x00000001
const HID_USAGE_PAGE_DIGITIZER = 0x0d
const HID_USAGE_TOUCHPAD = 0x05
const HID_USAGE_TIP_SWITCH = 0x42
const HID_USAGE_CONTACT_COUNT = 0x54
const HIDP_INPUT = 0
const HIDP_STATUS_SUCCESS = 0x00110000

interface TouchpadApi {
  register(hwndBuf: Buffer, remove: boolean): boolean
  readContactCount(lParam: Buffer): number | null
}

let cachedApi: TouchpadApi | null | undefined

function loadApi(): TouchpadApi | null {
  if (cachedApi !== undefined) return cachedApi
  if (process.platform !== 'win32') { cachedApi = null; return null }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = nodeRequire('koffi')
    const user32 = koffi.load('user32.dll')
    const hid = koffi.load('hid.dll')

    const RAWINPUTDEVICE = koffi.struct('ORIEL_RAWINPUTDEVICE', {
      usUsagePage: 'uint16',
      usUsage: 'uint16',
      dwFlags: 'uint32',
      hwndTarget: 'void *',
    })
    const RAWINPUTHEADER = koffi.struct('ORIEL_RAWINPUTHEADER', {
      dwType: 'uint32',
      dwSize: 'uint32',
      hDevice: 'uintptr_t',
      wParam: 'uintptr_t',
    })

    const headerSize = koffi.sizeof(RAWINPUTHEADER)
    const deviceSize = koffi.sizeof(RAWINPUTDEVICE)

    const RegisterRawInputDevices = user32.func(
      'bool __stdcall RegisterRawInputDevices(ORIEL_RAWINPUTDEVICE *pRawInputDevices, uint32 uiNumDevices, uint32 cbSize)'
    )
    const GetRawInputData = user32.func(
      'uint32 __stdcall GetRawInputData(void *hRawInput, uint32 uiCommand, void *pData, _Inout_ uint32 *pcbSize, uint32 cbSizeHeader)'
    )
    const GetRawInputDeviceInfoW = user32.func(
      'uint32 __stdcall GetRawInputDeviceInfoW(uintptr_t hDevice, uint32 uiCommand, void *pData, _Inout_ uint32 *pcbSize)'
    )
    const HidP_GetUsageValue = hid.func(
      'int32 __stdcall HidP_GetUsageValue(int32 ReportType, uint16 UsagePage, uint16 LinkCollection, uint16 Usage, _Out_ uint32 *UsageValue, void *PreparsedData, void *Report, uint32 ReportLength)'
    )
    const HidP_MaxUsageListLength = hid.func(
      'uint32 __stdcall HidP_MaxUsageListLength(int32 ReportType, uint16 UsagePage, void *PreparsedData)'
    )
    const HidP_GetUsages = hid.func(
      'int32 __stdcall HidP_GetUsages(int32 ReportType, uint16 UsagePage, uint16 LinkCollection, _Out_ uint16 *UsageList, _Inout_ uint32 *UsageLength, void *PreparsedData, void *Report, uint32 ReportLength)'
    )

    interface PreparsedEntry {
      buf: Buffer
      maxUsageLen: number
      usageBuf: Uint16Array
    }
    const preparsedCache = new Map<bigint, PreparsedEntry | null>()

    const getPreparsed = (hDevice: bigint): PreparsedEntry | null => {
      if (preparsedCache.has(hDevice)) return preparsedCache.get(hDevice) ?? null
      const sizePtr = [0]
      GetRawInputDeviceInfoW(hDevice, RIDI_PREPARSEDDATA, null, sizePtr)
      const needed = sizePtr[0] ?? 0
      if (needed <= 0) { preparsedCache.set(hDevice, null); return null }
      const buf = Buffer.allocUnsafe(needed)
      const written = GetRawInputDeviceInfoW(hDevice, RIDI_PREPARSEDDATA, buf, sizePtr)
      if (written === 0xffffffff) { preparsedCache.set(hDevice, null); return null }
      const maxUsageLen = HidP_MaxUsageListLength(HIDP_INPUT, HID_USAGE_PAGE_DIGITIZER, buf)
      const entry: PreparsedEntry = {
        buf,
        maxUsageLen,
        usageBuf: new Uint16Array(Math.max(1, maxUsageLen)),
      }
      preparsedCache.set(hDevice, entry)
      return entry
    }

    let rawBuf = Buffer.allocUnsafe(256)

    cachedApi = {
      register(hwndBuf: Buffer, remove: boolean): boolean {
        const hwnd = remove ? null : koffi.decode(hwndBuf, 'void *')
        return !!RegisterRawInputDevices(
          [{
            usUsagePage: HID_USAGE_PAGE_DIGITIZER,
            usUsage: HID_USAGE_TOUCHPAD,
            dwFlags: remove ? RIDEV_REMOVE : RIDEV_INPUTSINK,
            hwndTarget: hwnd,
          }],
          1,
          deviceSize,
        )
      },
      readContactCount(lParam: Buffer): number | null {
        const hRawInput = koffi.decode(lParam, 'void *')
        if (!hRawInput) return null
        const sizePtr = [0]
        if (GetRawInputData(hRawInput, RID_INPUT, null, sizePtr, headerSize) !== 0) return null
        const needed = sizePtr[0] ?? 0
        if (needed <= headerSize + 8) return null
        if (rawBuf.length < needed) rawBuf = Buffer.allocUnsafe(needed)
        const read = GetRawInputData(hRawInput, RID_INPUT, rawBuf, sizePtr, headerSize)
        if (read === 0xffffffff || read < headerSize + 8) return null

        const dwType = rawBuf.readUInt32LE(0)
        if (dwType !== RIM_TYPEHID) return null

        // RAWINPUTHEADER on x64 is 24 bytes (dwType:4, dwSize:4, hDevice:8, wParam:8);
        // on x86 it is 16 bytes (dwType:4, dwSize:4, hDevice:4, wParam:4).
        const hDevice = headerSize === 24
          ? rawBuf.readBigUInt64LE(8)
          : BigInt(rawBuf.readUInt32LE(8))
        const dwSizeHid = rawBuf.readUInt32LE(headerSize)
        const dwCount = rawBuf.readUInt32LE(headerSize + 4)
        if (!dwSizeHid || !dwCount) return null

        const preparsed = getPreparsed(hDevice)
        if (!preparsed) return null

        const dataOffset = headerSize + 8
        const valOut = [0]
        const usageLenPtr = [0]
        let lastCount: number | null = null
        for (let i = 0; i < dwCount; i++) {
          const start = dataOffset + i * dwSizeHid
          if (start + dwSizeHid > read) break
          const report = rawBuf.subarray(start, start + dwSizeHid)
          const st = HidP_GetUsageValue(
            HIDP_INPUT,
            HID_USAGE_PAGE_DIGITIZER,
            0,
            HID_USAGE_CONTACT_COUNT,
            valOut,
            preparsed.buf,
            report,
            dwSizeHid,
          )
          if (st !== HIDP_STATUS_SUCCESS) continue
          let active = valOut[0] ?? 0
          // A Precision Touchpad's lift-off frame still reports Contact Count > 0
          // while setting Tip Switch (0x42) to 0 for the lifted contacts. Checking
          // Tip Switch detects lift-off immediately instead of waiting for a
          // trailing Contact Count = 0 report (which may be delayed or omitted).
          if (active > 0 && preparsed.maxUsageLen > 0) {
            usageLenPtr[0] = preparsed.maxUsageLen
            const ust = HidP_GetUsages(
              HIDP_INPUT,
              HID_USAGE_PAGE_DIGITIZER,
              0,
              preparsed.usageBuf,
              usageLenPtr,
              preparsed.buf,
              report,
              dwSizeHid,
            )
            if (ust === HIDP_STATUS_SUCCESS) {
              const n = usageLenPtr[0] ?? 0
              let tips = 0
              for (let j = 0; j < n; j++) {
                if (preparsed.usageBuf[j] === HID_USAGE_TIP_SWITCH) tips++
              }
              active = Math.min(active, tips)
            }
          }
          lastCount = active
        }
        return lastCount
      },
    }
    return cachedApi
  } catch {
    cachedApi = null
    return null
  }
}

/**
 * Attaches passive Windows Precision Touchpad finger-count tracking to a
 * BaseWindow. Calls `onTwoFingers(down)` whenever 2+ fingers touch down or
 * lift off while this window is focused.
 */
export function attachPrecisionTouchpad(
  win: BaseWindow,
  onTwoFingers: (down: boolean) => void,
): () => void {
  const api = loadApi()
  if (!api) return () => {}

  const hwndBuf = win.getNativeWindowHandle()
  if (!api.register(hwndBuf, false)) return () => {}

  let down = false
  const setDown = (next: boolean) => {
    if (next === down) return
    down = next
    onTwoFingers(down)
  }

  win.hookWindowMessage(WM_INPUT, (_wParam, lParam) => {
    if (win.isDestroyed()) return
    // Only track while this window is the active foreground window, unless
    // we're releasing a previously active gesture.
    if (!win.isFocused()) {
      if (down) setDown(false)
      return
    }
    const count = api.readContactCount(lParam)
    if (count === null) return
    setDown(count >= 2)
  })

  const onFocus = () => { api.register(hwndBuf, false) }
  const onBlur = () => { if (down) setDown(false) }
  win.on('focus', onFocus)
  win.on('blur', onBlur)

  return () => {
    win.off('focus', onFocus)
    win.off('blur', onBlur)
    if (!win.isDestroyed()) {
      try { win.unhookWindowMessage(WM_INPUT) } catch {}
    }
    if (down) setDown(false)
  }
}
