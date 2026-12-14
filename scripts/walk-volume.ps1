$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class Walker {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr security, uint creation, uint flags, IntPtr template);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool DeviceIoControl(SafeFileHandle device, uint code, byte[] input, int inputSize, byte[] output, int outputSize, out int returned, IntPtr overlapped);
  public static string Walk(string volume) {
    using (SafeFileHandle handle = CreateFile(volume, 0x80000000, 7, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
      if (handle.IsInvalid) return "could not open, error " + Marshal.GetLastWin32Error();
      byte[] input = new byte[32];
      byte[] output = new byte[4 << 20];
      Stopwatch all = Stopwatch.StartNew();
      long longest = 0;
      int calls = 0;
      uint flags = 0x1F;
      while (true) {
        BitConverter.GetBytes(flags).CopyTo(input, 4);
        Stopwatch one = Stopwatch.StartNew();
        int returned;
        bool done = DeviceIoControl(handle, 0x90277, input, input.Length, output, output.Length, out returned, IntPtr.Zero);
        int error = Marshal.GetLastWin32Error();
        longest = Math.Max(longest, one.ElapsedMilliseconds);
        calls++;
        flags = 0x1E;
        if (!done) return calls + " calls in " + all.ElapsedMilliseconds + " ms, longest " + longest + " ms, ended with error " + error;
      }
    }
  }
}
'@
[Console]::Out.WriteLine('walker ready')
while ($null -ne ($line = [Console]::In.ReadLine())) {
  [Console]::Out.WriteLine([Walker]::Walk('\\.\C:'))
}
