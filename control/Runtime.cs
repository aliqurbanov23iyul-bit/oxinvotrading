using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.ServiceProcess;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

namespace Oxinvo {
  internal sealed class Runtime {
    internal readonly string Root;
    internal readonly string Profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "OXINVO");
    internal readonly string Exe = System.Reflection.Assembly.GetExecutingAssembly().Location;
    internal const string LocalUrl = "http://127.0.0.1:3000";
    internal const string DomainUrl = "https://oxinvo.com";
    static readonly Regex Secret = new Regex(@"\b\d{5,16}:[A-Za-z0-9_-]{20,100}\b|(?im)^(\s*[A-Z0-9_]*(?:TOKEN|PASSWORD|SECRET|API_KEY)\s*[:=]).*$");
    static readonly DateTime Epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    internal Runtime() {
      var beside=Path.GetDirectoryName(Exe);
      var desktop=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"oxinvotrading","oxinvo-local");
      Root=new[]{beside,desktop}.FirstOrDefault(folder=>File.Exists(Path.Combine(folder,"scripts","runtime.ps1")));
      if(Root==null)throw new InvalidOperationException("EXE faylını oxinvo-local layihə qovluğundan aç.");
      var installed=Path.Combine(Root,"OXINVO-Control-Center.exe");
      if(File.Exists(installed))Exe=installed;
    }

    internal static string Safe(string value) { return Secret.Replace(value ?? "", "[gizli]"); }
    internal static string Read(string path) {
      using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
      using(var reader=new StreamReader(stream,Encoding.UTF8)) return reader.ReadToEnd();
    }
    internal static Dictionary<string,object> Json(string path) {
      try { return new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(Read(path)); }
      catch(IOException) { return null; } catch(UnauthorizedAccessException) { return null; } catch(ArgumentException) { return null; }
    }
    internal static string Value(Dictionary<string,object> json,string key) {
      object value;
      return json!=null&&json.TryGetValue(key,out value)&&value!=null?Convert.ToString(value,System.Globalization.CultureInfo.InvariantCulture):"";
    }
    internal Dictionary<string,object> CurrentInstance() { return Json(Path.Combine(Root,"runtime","state.json")); }
    internal string Bridge() {
      Guid instance;
      return Guid.TryParseExact(Value(CurrentInstance(),"instance"),"D",out instance) ? Path.Combine(Profile,"Control",instance.ToString("D")) : null;
    }
    internal static long Now() { return (long)(DateTime.UtcNow-Epoch).TotalMilliseconds; }
    internal Dictionary<string,object> Snapshot() {
      var folder=Bridge();
      if(folder==null)return null;
      var data=Json(Path.Combine(folder,"status.json"));
      long stamp;
      return long.TryParse(Value(data,"at"),out stamp)&&Math.Abs(Now()-stamp)<6000&&Value(data,"instance")==Path.GetFileName(folder)?data:null;
    }
    internal void Scanner(string action) {
      var folder=Bridge();
      if(folder==null||Snapshot()==null)throw new InvalidOperationException("İdarəetmə kanalı hazır deyil. Backend-i yenidən başlat.");
      var id=Guid.NewGuid().ToString("N");
      var request=Path.Combine(folder,"cmd-"+id+".json");
      var reply=Path.Combine(folder,"reply-"+id+".json");
      File.WriteAllText(request+".tmp",new JavaScriptSerializer().Serialize(new { action=action, at=Now() }),new UTF8Encoding(false));
      File.Move(request+".tmp",request);
      for(var i=0;i<50;i++){
        var response=Json(reply);
        if(response!=null){File.Delete(reply);if(Value(response,"ok")=="True")return;throw new InvalidOperationException("Sorğu qəbul edilmədi.");}
        if(Bridge()!=folder)break;
        Thread.Sleep(140);
      }
      throw new InvalidOperationException("Backend idarəetmə sorğusuna cavab vermədi.");
    }

    internal string Action(string action) {
      var info=new ProcessStartInfo {
        FileName=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),"WindowsPowerShell","v1.0","powershell.exe"),
        Arguments="-NoProfile -NonInteractive -ExecutionPolicy Bypass -File \""+Path.Combine(Root,"scripts","runtime.ps1")+"\" "+action,
        WorkingDirectory=Root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true
      };
      var output=new StringBuilder();
      using(var proc=new Process{StartInfo=info}) {
        DataReceivedEventHandler capture=(sender,args)=>{if(args.Data!=null)lock(output){output.AppendLine(Safe(args.Data));}};
        proc.OutputDataReceived+=capture;
        proc.ErrorDataReceived+=capture;
        proc.Start();proc.BeginOutputReadLine();proc.BeginErrorReadLine();
        if(!proc.WaitForExit(85000))throw new System.TimeoutException("Əməliyyatın cavabı gecikdi. Statusu yoxla.");
        proc.WaitForExit();
        string result;
        lock(output){result=output.ToString().Trim();}
        if(proc.ExitCode!=0)throw new InvalidOperationException(result.Length==0?"Windows başladıcısı xətası: "+proc.ExitCode:result);
        return result;
      }
    }
    internal string LocalHealth() {
      try {
        var request=(HttpWebRequest)WebRequest.Create(LocalUrl+"/api/health");
        request.Timeout=1600;request.Proxy=null;request.AllowAutoRedirect=false;
        using(var response=(HttpWebResponse)request.GetResponse()){
          var own=Value(CurrentInstance(),"instance");
          return response.StatusCode==HttpStatusCode.OK&&own!=""&&response.Headers["X-Oxinvo-Instance"]==own?"online":"unverified";
        }
      } catch(WebException){return "offline";}
    }
    internal string DomainHealth() {
      try {
        var request=(HttpWebRequest)WebRequest.Create(DomainUrl+"/api/health");
        request.Timeout=2500;request.AllowAutoRedirect=false;
        using(var response=(HttpWebResponse)request.GetResponse()){
          if(!String.IsNullOrEmpty(response.Headers["X-Vercel-Id"]))return "Vercel proxy görünür";
          var own=Value(CurrentInstance(),"instance");
          if(response.StatusCode==HttpStatusCode.OK&&own!=""&&response.Headers["X-Oxinvo-Instance"]==own)return "HTTPS 200 · eyni backend";
          return "HTTPS · backend təsdiqlənmədi";
        }
      }catch(WebException){return "HTTPS əlçatan deyil";}
    }
    internal string Tunnel() {
      try {using(var service=new ServiceController("cloudflared"))return service.Status.ToString();}
      catch(InvalidOperationException){return "unknown";}
      catch(System.ComponentModel.Win32Exception){return "unknown";}
    }
    internal void StartTunnel() {
      if(Tunnel()!="Stopped")return;
      using(var service=new ServiceController("cloudflared")){
        service.Start();service.WaitForStatus(ServiceControllerStatus.Running,TimeSpan.FromSeconds(12));
      }
    }
    internal string Log() {
      var path=Path.Combine(Root,"runtime","backend.log");
      if(!File.Exists(path))return "";
      try {
        using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){
          if(stream.Length>24576)stream.Seek(-24576,SeekOrigin.End);
          using(var reader=new StreamReader(stream,Encoding.UTF8))return Safe(reader.ReadToEnd());
        }
      } catch(IOException){return "";}
    }

    internal static void Open(string target){Process.Start(new ProcessStartInfo{FileName=target,UseShellExecute=true});}
    string Shortcut(string folder) { return Path.Combine(folder,"OXINVO Control Center.lnk"); }
    static void MakeLink(string path,string target,string args,string working) {
      var shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
      try {
        dynamic link=((dynamic)shell).CreateShortcut(path);
        try {link.TargetPath=target;link.Arguments=args;link.WorkingDirectory=working;link.Description="OXINVO Control Center";link.Save();}
        finally{System.Runtime.InteropServices.Marshal.FinalReleaseComObject(link);}
      }finally{System.Runtime.InteropServices.Marshal.FinalReleaseComObject(shell);}
    }
    internal void DesktopLink() { MakeLink(Shortcut(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory)),Exe,"",Root); }
    string StartupFolder { get { return Environment.GetFolderPath(Environment.SpecialFolder.Startup); } }
    string LegacyStartup { get { return Path.Combine(StartupFolder,"OXINVO-Local.vbs"); } }
    bool RecognizedLegacy() { return File.Exists(LegacyStartup)&&Read(LegacyStartup).IndexOf(Path.Combine(Root,"start.bat"),StringComparison.OrdinalIgnoreCase)>=0; }
    internal bool StartupEnabled() { return File.Exists(Shortcut(StartupFolder))||RecognizedLegacy(); }
    void Archive(string path) {
      if(!File.Exists(path))return;
      var folder=Path.Combine(Profile,"StartupBackup");
      Directory.CreateDirectory(folder);
      File.Move(path,Path.Combine(folder,DateTime.UtcNow.ToString("yyyyMMddHHmmssfff")+"-"+Guid.NewGuid().ToString("N")+"-"+Path.GetFileName(path)));
    }
    internal void Startup(bool enabled) {
      var link=Shortcut(StartupFolder);
      var legacy=RecognizedLegacy();
      if(enabled)MakeLink(link,Exe,"--startup",Root);
      else Archive(link);
      if(legacy)Archive(LegacyStartup);
    }
    internal void MigrateStartup(){if(RecognizedLegacy())Startup(true);}

    string TelegramEnv { get { return Path.Combine(Profile,"telegram.env"); } }
    internal string TelegramIds() {
      if(!File.Exists(TelegramEnv))return "";
      var m=Regex.Match(Read(TelegramEnv),@"(?m)^TELEGRAM_ALLOWED_IDS=([^\r\n]*)");
      return m.Success?m.Groups[1].Value:"";
    }
    internal void SaveTelegram(string token,string ids) {
      token=token.Trim();
      ids=string.Join(",",ids.Split(',').Select(x=>x.Trim()).Where(x=>x.Length!=0).Distinct());
      if(!Regex.IsMatch(ids,@"^[1-9]\d{0,15}(?:,[1-9]\d{0,15}){0,49}$"))throw new InvalidOperationException("1–50 düzgün Telegram ID-si daxil et.");
      var prior=File.Exists(TelegramEnv)?Read(TelegramEnv):"";
      if(token=="")token=Regex.Match(prior,@"(?m)^TELEGRAM_BOT_TOKEN=([^\r\n]*)").Groups[1].Value;
      if(!Regex.IsMatch(token,@"^\d{5,16}:[A-Za-z0-9_-]{20,100}$"))throw new InvalidOperationException("Düzgün Telegram tokeni daxil et.");
      var other=Regex.Split(prior,"\r?\n").Where(line=>line.Length>0&&!Regex.IsMatch(line,@"^\s*(?:TELEGRAM_BOT_TOKEN|TELEGRAM_ALLOWED_IDS)\s*="));
      Directory.CreateDirectory(Profile);
      var temp=Path.Combine(Profile,Guid.NewGuid().ToString("N")+".tmp");
      try {
        File.WriteAllLines(temp,other.Concat(new[]{"TELEGRAM_BOT_TOKEN="+token,"TELEGRAM_ALLOWED_IDS="+ids}),new UTF8Encoding(false));
        if(File.Exists(TelegramEnv))File.Replace(temp,TelegramEnv,TelegramEnv+"."+DateTime.UtcNow.ToString("yyyyMMddHHmmssfff")+".backup");
        else File.Move(temp,TelegramEnv);
      }finally{if(File.Exists(temp))File.Delete(temp);}
    }
  }
}
