using System;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Threading;

// PROJECT kökündeki project-manual.exe, project-manual klasörünü yerel HTTP sunucusuyla açar.
// Çalışma dizini exe'nin durduğu klasördür; tarayıcı /project-manual/giris.html adresine gider.
class HandoverLauncher {
  static int Main() {
    string dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
    string page = Path.Combine(dir, "project-manual", "giris.html");
    if (!File.Exists(page)) {
      Console.WriteLine("project-manual\\giris.html bulunamadı: " + page);
      Console.WriteLine("Exe, PROJECT klasörünün içinde durmalı.");
      Console.WriteLine("Kapatmak için bir tuşa basın.");
      Console.ReadKey(true);
      return 1;
    }

    string python = FindPython();
    if (python == null) {
      Console.WriteLine("python.exe bulunamadı. Python kurulu olmalı ve PATH içinde olmalı.");
      Console.WriteLine("Kapatmak için bir tuşa basın.");
      Console.ReadKey(true);
      return 1;
    }

    int port = FreePort(8933, 8999);
    if (port == 0) {
      Console.WriteLine("8933-8999 arasında boş port yok.");
      Console.WriteLine("Kapatmak için bir tuşa basın.");
      Console.ReadKey(true);
      return 1;
    }

    string url = "http://127.0.0.1:" + port + "/project-manual/giris.html";
    Console.WriteLine("Sunucu: " + url);
    Console.WriteLine("Kök: " + dir);
    Console.WriteLine("Kapatınca sunucu da kapanır.");

    var run = new ProcessStartInfo();
    run.FileName = python;
    run.Arguments = "-m http.server " + port + " --bind 127.0.0.1";
    run.WorkingDirectory = dir;
    run.UseShellExecute = false;
    Process proc;
    try {
      proc = Process.Start(run);
    } catch (Exception ex) {
      Console.WriteLine("Sunucu başlatılamadı.");
      Console.WriteLine(ex.Message);
      Console.WriteLine("Kapatmak için bir tuşa basın.");
      Console.ReadKey(true);
      return 1;
    }

    if (!WaitUntilUp(proc, port)) {
      Console.WriteLine("Sunucu ayağa kalkmadı.");
      if (!proc.HasExited) proc.Kill();
      Console.WriteLine("Kapatmak için bir tuşa basın.");
      Console.ReadKey(true);
      return 1;
    }

    Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    proc.WaitForExit();
    return proc.ExitCode;
  }

  // PATH ve kullanıcı Python kurulumunda python.exe arar. WindowsApps kısayolunu atlar.
  // Kullanım: HandoverLauncher.Main.
  static string FindPython() {
    string path = Environment.GetEnvironmentVariable("PATH") ?? "";
    foreach (string part in path.Split(';')) {
      string dir = part.Trim();
      if (dir.Length == 0) continue;
      if (dir.IndexOf("WindowsApps", StringComparison.OrdinalIgnoreCase) >= 0) continue;
      string candidate = Path.Combine(dir, "python.exe");
      if (File.Exists(candidate)) return candidate;
    }
    string local = Path.Combine(
      Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
      "Programs", "Python");
    if (!Directory.Exists(local)) return null;
    string[] installs = Directory.GetDirectories(local);
    Array.Sort(installs, StringComparer.OrdinalIgnoreCase);
    Array.Reverse(installs);
    foreach (string install in installs) {
      string candidate = Path.Combine(install, "python.exe");
      if (File.Exists(candidate)) return candidate;
    }
    return null;
  }

  // first ile last arasında boş ilk portu döner. Başka süreç kabul ediyorsa o portu atlar. Yoksa 0.
  // Kullanım: HandoverLauncher.Main.
  static int FreePort(int first, int last) {
    for (int port = first; port <= last; port++) {
      if (Accepts(port)) continue;
      var probe = new TcpListener(System.Net.IPAddress.Loopback, port);
      try {
        probe.Start();
        probe.Stop();
        return port;
      } catch {
        try { probe.Stop(); } catch { }
      }
    }
    return 0;
  }

  // 127.0.0.1 üzerinde bu porta kısa sürede bağlanılabiliyorsa true.
  // Kullanım: HandoverLauncher.FreePort.
  static bool Accepts(int port) {
    try {
      using (var client = new TcpClient()) {
        var wait = client.BeginConnect("127.0.0.1", port, null, null);
        if (!wait.AsyncWaitHandle.WaitOne(300)) return false;
        client.EndConnect(wait);
        return client.Connected;
      }
    } catch {
      return false;
    }
  }

  // Sunucu porta kabul verene kadar bekler. Süreç erken biterse false.
  // Kullanım: HandoverLauncher.Main.
  static bool WaitUntilUp(Process proc, int port) {
    DateTime until = DateTime.UtcNow.AddSeconds(8);
    while (DateTime.UtcNow < until) {
      if (proc.HasExited) return false;
      try {
        using (var client = new TcpClient("127.0.0.1", port)) {
          return true;
        }
      } catch {
        Thread.Sleep(150);
      }
    }
    return false;
  }
}
