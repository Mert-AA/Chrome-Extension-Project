using System;
using System.Diagnostics;
using System.IO;

// popup-e2e klasöründe çift tıklanınca tüm testleri koşar.
// Bitince rapor.html dosyasını açar ve Playwright rapor sunucusunu ayrı pencerede başlatır.
class PopupE2ELauncher {
  static int Main() {
    string dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
    Console.WriteLine("Testler başlıyor: " + dir);
    var run = new ProcessStartInfo();
    run.FileName = "cmd.exe";
    run.Arguments = "/d /s /c \"npx playwright test\"";
    run.WorkingDirectory = dir;
    run.UseShellExecute = false;
    Process proc;
    try {
      proc = Process.Start(run);
    } catch (Exception ex) {
      Console.WriteLine("Test başlatılamadı. Node.js kurulu olmalı ve npx PATH içinde olmalı.");
      Console.WriteLine(ex.Message);
      Console.WriteLine("Kapatmak için bir tuşa basın.");
      Console.ReadKey(true);
      return 1;
    }
    proc.WaitForExit();
    string report = Path.Combine(dir, "rapor.html");
    if (File.Exists(report)) {
      Console.WriteLine("Rapor açılıyor: " + report);
      Process.Start(new ProcessStartInfo(report) { UseShellExecute = true });
    } else {
      Console.WriteLine("rapor.html oluşmadı. Testler rapor yazamadan bitti.");
    }
    string playwrightReport = Path.Combine(dir, "playwright-report", "index.html");
    if (File.Exists(playwrightReport)) {
      Console.WriteLine("Playwright rapor sunucusu açılıyor.");
      var server = new ProcessStartInfo();
      server.FileName = "cmd.exe";
      server.Arguments = "/d /s /k \"npx playwright show-report playwright-report\"";
      server.WorkingDirectory = dir;
      server.UseShellExecute = true;
      Process.Start(server);
    } else {
      Console.WriteLine("playwright-report oluşmadı. Sunucu açılmadı.");
    }
    Console.WriteLine("Çıkış kodu: " + proc.ExitCode);
    Console.WriteLine("Kapatmak için bir tuşa basın.");
    Console.ReadKey(true);
    return proc.ExitCode;
  }
}
