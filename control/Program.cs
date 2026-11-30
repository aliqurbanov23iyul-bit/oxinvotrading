using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Oxinvo {
  internal static class Program {
    internal static readonly uint ShowMessage=RegisterWindowMessage("OXINVO.ControlCenter.Show");
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern uint RegisterWindowMessage(string name);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd,uint msg,IntPtr w,IntPtr l);

    [STAThread] static int Main(string[] args) {
      bool first;
      using(var mutex=new Mutex(true,"Local\\OXINVO-ControlCenter",out first)) {
        if(!first){PostMessage(new IntPtr(0xffff),ShowMessage,IntPtr.Zero,IntPtr.Zero);return 0;}
        try {
          Application.EnableVisualStyles();
          Application.SetCompatibleTextRenderingDefault(false);
          var runtime=new Runtime();
          if(args.Contains("--install-shortcut")){runtime.DesktopLink();return 0;}
          if(args.Contains("--self-test")){
            using(var dashboard=new Dashboard(runtime,false)){
              if(dashboard.TileCount!=6)throw new InvalidOperationException("Status layout incomplete.");
              File.WriteAllText(Path.Combine(runtime.Root,"runtime","control-ui-test.txt"),"PASS Windows Forms dashboard, 6 components, tray and commands.");
            }
            return 0;
          }
          Application.Run(new Dashboard(runtime,args.Contains("--startup")));
          return 0;
        } catch(Exception error) {
          if(args.Contains("--self-test")||args.Contains("--install-shortcut"))return 1;
          MessageBox.Show(Runtime.Safe(error.Message),"OXINVO Control Center",MessageBoxButtons.OK,MessageBoxIcon.Error);
          return 1;
        }
      }
    }
  }

  internal sealed class Tile : Control {
    internal readonly string Title;
    string state="Yoxlanılır", detail="";
    Color dot=Theme.Muted;
    internal float Pulse;
    internal Tile(string title) {
      Title=title;
      SetStyle(ControlStyles.AllPaintingInWmPaint|ControlStyles.OptimizedDoubleBuffer|ControlStyles.UserPaint|ControlStyles.ResizeRedraw,true);
      Margin=new Padding(6);
      AccessibleName=title;
      MinimumSize=new Size(0,76);
    }
    internal void Set(string name,string sub,Color tint) {
      if(state==name&&detail==sub&&dot==tint)return;
      state=name;detail=sub;dot=tint;AccessibleDescription=state+" "+detail;
      Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e) {
      var g=e.Graphics;
      g.SmoothingMode=SmoothingMode.AntiAlias;
      var box=new RectangleF(1,1,Width-2,Height-2);
      using(var shape=Theme.Round(box,12))
      using(var brush=new SolidBrush(Theme.Panel))
      using(var pen=new Pen(Theme.Edge)) {g.FillPath(brush,shape);g.DrawPath(pen,shape);}
      using(var brush=new SolidBrush(Color.FromArgb(22+(int)(Pulse*35),dot)))g.FillEllipse(brush,Width-34,11,22,22);
      using(var brush=new SolidBrush(dot))g.FillEllipse(brush,Width-29,16,12,12);
      var titleBounds=new Rectangle(15,12,Math.Max(0,Width-54),20);
      TextRenderer.DrawText(g,Title,Theme.Small,titleBounds,Theme.Muted,TextFormatFlags.EndEllipsis|TextFormatFlags.SingleLine);
      TextRenderer.DrawText(g,state,Theme.Bold,new Rectangle(15,34,Math.Max(0,Width-25),28),Theme.Text,TextFormatFlags.EndEllipsis|TextFormatFlags.SingleLine);
      TextRenderer.DrawText(g,detail,Theme.Small,new Rectangle(15,65,Math.Max(0,Width-25),18),Theme.Muted,TextFormatFlags.EndEllipsis|TextFormatFlags.SingleLine);
    }
  }
  internal static class Theme {
    internal static readonly Color Back=Color.FromArgb(10,16,25), Panel=Color.FromArgb(20,30,44), Edge=Color.FromArgb(46,62,79);
    internal static readonly Color Text=Color.FromArgb(233,241,247), Muted=Color.FromArgb(151,170,188), Green=Color.FromArgb(87,224,178);
    internal static readonly Color Amber=Color.FromArgb(250,195,103), Red=Color.FromArgb(249,135,148);
    internal static readonly Font Small=new Font("Segoe UI",9), Bold=new Font("Segoe UI",15,FontStyle.Bold);
    internal static GraphicsPath Round(RectangleF r,float radius) {
      var p=new GraphicsPath();var d=radius*2;
      p.AddArc(r.X,r.Y,d,d,180,90);p.AddArc(r.Right-d,r.Y,d,d,270,90);
      p.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);p.AddArc(r.X,r.Bottom-d,d,d,90,90);p.CloseFigure();return p;
    }
    internal static Button Button(string text,Color color) {
      var b=new Button{Text=text,AutoSize=true,MinimumSize=new Size(88,36),Margin=new Padding(0,0,8,4),
        BackColor=color,ForeColor=color==Green?Back:Text,FlatStyle=FlatStyle.Flat,UseVisualStyleBackColor=false,
        Font=new Font("Segoe UI",9,FontStyle.Bold),Cursor=Cursors.Hand,Padding=new Padding(8,0,8,0)};
      b.FlatAppearance.BorderColor=Edge;
      return b;
    }
    internal static Label Label(string text,Font font,Color color) {return new Label{Text=text,Font=font,ForeColor=color,AutoSize=true};}
  }

  internal sealed class Dashboard : Form {
    readonly Runtime runtime;
    readonly Dictionary<string,Tile> tiles=new Dictionary<string,Tile>();
    readonly Dictionary<string,Button> commands=new Dictionary<string,Button>();
    readonly System.Windows.Forms.Timer refresh=new System.Windows.Forms.Timer{Interval=2000}, animation=new System.Windows.Forms.Timer{Interval=90};
    readonly NotifyIcon tray;
    readonly Label stateLabel=Theme.Label("İşə hazırdır",Theme.Small,Theme.Muted);
    readonly TextBox logs=new TextBox{Multiline=true,ReadOnly=true,ScrollBars=ScrollBars.Both,WordWrap=false,BackColor=Theme.Back,ForeColor=Theme.Text,BorderStyle=BorderStyle.FixedSingle,Dock=DockStyle.Fill,Font=new Font("Consolas",9)};
    readonly CheckBox errorsOnly=new CheckBox{Text="Yalnız xətalar",AutoSize=true,ForeColor=Theme.Muted};
    readonly bool auto;
    bool busy,updating,exit;
    float phase;
    string operationLog="",lastLogs="",publicHealth="Windows Tunnel xidməti";
    DateTime nextPublic=DateTime.MinValue;
    internal int TileCount {get {return tiles.Count;}}

    internal Dashboard(Runtime runtime,bool auto) {
      this.runtime=runtime;this.auto=auto;
      Text="OXINVO Control Center"; Icon=SystemIcons.Application; MinimumSize=new Size(740,660); Size=new Size(960,740);
      BackColor=Theme.Back;ForeColor=Theme.Text;StartPosition=FormStartPosition.CenterScreen;Font=Theme.Small;
      BuildLayout();
      var menu=new ContextMenuStrip();
      menu.Items.Add("Paneli aç",null,(s,e)=>Reveal());
      foreach(var name in new[]{"START","STOP","PAUSE","RESUME","RESTART"}){
        var action=name;
        menu.Items.Add(action,null,async(s,e)=>await Dispatch(action));
      }
      menu.Items.Add(new ToolStripSeparator());
      menu.Items.Add("Control Center-i bağla",null,(s,e)=>{exit=true;Close();});
      tray=new NotifyIcon{Icon=Icon,Text="OXINVO Control Center",ContextMenuStrip=menu};
      tray.DoubleClick+=(s,e)=>Reveal();
      refresh.Tick+=async(s,e)=>await RefreshState();
      animation.Tick+=(s,e)=>{
        if(!Visible||WindowState==FormWindowState.Minimized)return;
        phase+=.16f;
        foreach(var tile in tiles.Values){tile.Pulse=(float)((Math.Sin(phase)+1)/2);tile.Invalidate();}
      };
      Shown+=async(s,e)=>{
        tray.Visible=true;
        refresh.Start();animation.Start();
        try{runtime.DesktopLink();runtime.MigrateStartup();}catch(Exception error){Record(error.Message,true);}
        if(this.auto){Hide();ShowInTaskbar=false;await Dispatch("START");}
        else await RefreshState();
      };
      Resize+=(s,e)=>{if(WindowState==FormWindowState.Minimized&&tray.Visible){Hide();ShowInTaskbar=false;}};
      FormClosing+=(s,e)=>{if(!exit&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Hide();ShowInTaskbar=false;}};
    }

    void BuildLayout() {
      var grid=new TableLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(22,18,22,12),ColumnCount=1,RowCount=7};
      grid.RowStyles.Add(new RowStyle(SizeType.Absolute,56));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,50));
      grid.RowStyles.Add(new RowStyle(SizeType.Absolute,210));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,48));
      grid.RowStyles.Add(new RowStyle(SizeType.Absolute,35));grid.RowStyles.Add(new RowStyle(SizeType.Percent,100));
      grid.RowStyles.Add(new RowStyle(SizeType.Absolute,29));
      Controls.Add(grid);
      var top=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false};
      top.Controls.Add(Theme.Label("OXINVO",new Font("Segoe UI",27,FontStyle.Bold),Theme.Green));
      var subtitle=Theme.Label("CONTROL CENTER",new Font("Segoe UI",12,FontStyle.Bold),Theme.Text);
      subtitle.Margin=new Padding(10,16,0,0);top.Controls.Add(subtitle);grid.Controls.Add(top,0,0);
      var bar=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false,Padding=new Padding(3,4,0,0)};
      foreach(var action in new[]{"START","STOP","PAUSE","RESUME","RESTART"}){
        var button=Theme.Button(action,action=="START"?Theme.Green:Theme.Panel);
        var task=action;
        button.Click+=async(s,e)=>await Dispatch(task);commands.Add(task,button);bar.Controls.Add(button);
      }
      grid.Controls.Add(bar,0,1);
      var cards=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=3,RowCount=2};
      for(var i=0;i<3;i++)cards.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,33.33f));
      for(var i=0;i<2;i++)cards.RowStyles.Add(new RowStyle(SizeType.Percent,50));
      var names=new[]{"Backend","Telegram","Binance","Cloudflare","News Engine","SQLite"};
      for(var i=0;i<names.Length;i++){var tile=new Tile(names[i]){Dock=DockStyle.Fill};tiles.Add(names[i],tile);cards.Controls.Add(tile,i%3,i/3);}
      grid.Controls.Add(cards,0,2);
      var links=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false,Padding=new Padding(3,5,0,0)};
      Add(links,"Lokal panel",()=>Runtime.Open(Runtime.LocalUrl));
      Add(links,"OXINVO.COM",()=>Runtime.Open(Runtime.DomainUrl));
      Add(links,"Ayarlar",()=>{using(var form=new SettingsWindow(runtime))form.ShowDialog(this);});
      Add(links,"Log qovluğu",()=>Runtime.Open(Path.Combine(runtime.Root,"runtime")));
      grid.Controls.Add(links,0,3);
      var activity=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false,Padding=new Padding(3,3,0,0)};
      activity.Controls.Add(Theme.Label("Sistem jurnalı",new Font("Segoe UI",10,FontStyle.Bold),Theme.Text));activity.Controls.Add(errorsOnly);
      errorsOnly.CheckedChanged+=(s,e)=>RenderLogs();
      grid.Controls.Add(activity,0,4);grid.Controls.Add(logs,0,5);grid.Controls.Add(stateLabel,0,6);
    }
    void Add(FlowLayoutPanel row,string label,Action call) {
      var control=Theme.Button(label,Theme.Panel);
      control.Click+=(s,e)=>{try{call();}catch(Exception error){Record(error.Message,true);}};
      row.Controls.Add(control);
    }

    protected override void WndProc(ref Message message) {
      if((uint)message.Msg==Program.ShowMessage)Reveal();
      base.WndProc(ref message);
    }
    void Reveal(){ShowInTaskbar=true;Show();WindowState=FormWindowState.Normal;Activate();}
    void Record(string line,bool error) {
      var safe=Runtime.Safe(line);
      stateLabel.Text=safe.Split('\n')[0];
      stateLabel.ForeColor=error?Theme.Red:Theme.Muted;
      operationLog+=DateTime.Now.ToString("HH:mm:ss")+" "+(error?"ERROR ":"")+safe+Environment.NewLine;
      if(operationLog.Length>16000)operationLog=operationLog.Substring(operationLog.Length-16000);
      RenderLogs();
    }
    void RenderLogs() {
      var value=lastLogs+Environment.NewLine+operationLog;
      if(errorsOnly.Checked)value=string.Join(Environment.NewLine,value.Split('\n').Where(x=>x.IndexOf("error",StringComparison.OrdinalIgnoreCase)>=0||x.IndexOf("failed",StringComparison.OrdinalIgnoreCase)>=0||x.Contains("\"code\":1")));
      if(logs.Text==value)return;
      logs.Text=value;logs.SelectionStart=logs.TextLength;logs.ScrollToCaret();
    }

    async Task Dispatch(string action) {
      if(busy)return;
      busy=true;
      foreach(var button in commands.Values)button.Enabled=false;
      Record(action+" · icra olunur",false);
      try {
        await Task.Run(()=>{
          if(action=="PAUSE"||action=="RESUME"){runtime.Scanner(action.ToLowerInvariant());return;}
          if(action=="START"&&runtime.LocalHealth()=="online")return;
          var native=action.Substring(0,1)+action.Substring(1).ToLowerInvariant();
          runtime.Action(native);
        });
        Record(action+" · tamamlandı",false);
        if(action=="START"||action=="RESTART")try{await Task.Run(()=>runtime.StartTunnel());}catch(Exception){Record("Windows Cloudflare xidmətini başlatmağa icazə vermədi.",true);}
      } catch(Exception error) {Record(error.Message,true);}
      finally{busy=false;foreach(var button in commands.Values)button.Enabled=true;}
      await RefreshState();
    }

    static void Present(Tile tile,string state,string detail) {
      var color=Theme.Muted;
      switch(state) {
        case "online": case "Running": case "ok": state="İşləyir";color=Theme.Green;break;
        case "offline": case "unavailable": case "Stopped": state="Dayanıb";color=Theme.Red;break;
        case "waiting": case "connecting": state="Gözləyir";color=Theme.Amber;break;
        case "paused": state="Fasilədə";color=Theme.Amber;break;
        case "scanning": state="Skan edilir";color=Theme.Green;break;
        case "degraded": state="Məhdud";color=Theme.Amber;break;
        case "unconfigured": state="Qurulmayıb";color=Theme.Amber;break;
        case "unverified": state="Təsdiqlənməyib";color=Theme.Amber;break;
        default: state="Məlumat yoxdur";break;
      }
      tile.Set(state,detail,color);
    }
    static string Binance(string rest,string socket) {
      if(rest=="online"&&socket=="online")return "online";
      if(rest=="online"||socket=="online")return "degraded";
      return rest=="unavailable"&&socket=="unavailable"?"unavailable":rest;
    }
    static string ServiceState(string value){
      return value=="online"?"OK":value=="unavailable"?"xəta":value==""?"—":value;
    }
    async Task RefreshState() {
      if(updating||IsDisposed)return;updating=true;
      try {
        var result=await Task.Run(()=>new {snapshot=runtime.Snapshot(),health=runtime.LocalHealth(),tunnel=runtime.Tunnel(),log=runtime.Log()});
        if(IsDisposed)return;
        var state=result.snapshot;
        var health=result.health;
        var scanner=Runtime.Value(state,"scanner");
        var rest=Runtime.Value(state,"binanceRest");
        var websocket=Runtime.Value(state,"binanceSocket");
        var scannerText=scanner=="paused"?"Skaner fasilədə":scanner=="scanning"?"Skaner işləyir":"Lokal port 3000";
        Present(tiles["Backend"],health,health=="online"&&state==null?"Status üçün RESTART et":scannerText);
        Present(tiles["Telegram"],Runtime.Value(state,"telegram"),"Bot polling");
        Present(tiles["Binance"],Binance(rest,websocket),"REST "+ServiceState(rest)+"  ·  WS "+ServiceState(websocket));
        Present(tiles["Cloudflare"],result.tunnel,publicHealth);
        if(DateTime.UtcNow>=nextPublic){nextPublic=DateTime.UtcNow.AddSeconds(12);RefreshPublic(result.tunnel);}
        object sources;
        int total;
        int.TryParse(Runtime.Value(state,"newsCount"),out total);
        var feeds=state!=null&&state.TryGetValue("news",out sources)?sources as IDictionary:null;
        var available=feeds==null?0:feeds.Values.Cast<object>().Count(item=>Convert.ToString(item)=="online");
        Present(tiles["News Engine"],state==null?"":total==0?"unconfigured":available==total?"online":available>0?"degraded":feeds!=null&&feeds.Count>0?"unavailable":"waiting",available+"/"+total+" aktiv mənbə");
        Present(tiles["SQLite"],Runtime.Value(state,"sqlite"),"Lokal verilənlər bazası");
        if(!busy){
          commands["PAUSE"].Enabled=state!=null&&scanner!="paused";
          commands["RESUME"].Enabled=state!=null&&scanner=="paused";
        }
        lastLogs=result.log;RenderLogs();
        tray.Text="OXINVO · "+(health=="online"?scanner=="paused"?"Fasilədə":"İşləyir":"Dayanıb");
      } catch(Exception error){if(!IsDisposed)Record(error.Message,true);}
      finally{updating=false;}
    }
    async void RefreshPublic(string service) {
      try {
        publicHealth=await Task.Run(()=>runtime.DomainHealth());
        if(!IsDisposed)Present(tiles["Cloudflare"],service,publicHealth);
      }catch(Exception){if(!IsDisposed)Present(tiles["Cloudflare"],service,"HTTPS yoxlanmadı");}
    }
    protected override void Dispose(bool disposing){
      if(disposing){refresh.Dispose();animation.Dispose();if(tray!=null){tray.Visible=false;tray.Dispose();}}
      base.Dispose(disposing);
    }
  }

  internal sealed class SettingsWindow:Form{
    readonly Runtime runtime;
    readonly TextBox token=new TextBox{Width=430,UseSystemPasswordChar=true,BackColor=Theme.Back,ForeColor=Theme.Text};
    readonly TextBox ids=new TextBox{Width=430,BackColor=Theme.Back,ForeColor=Theme.Text};
    readonly CheckBox launch=new CheckBox{Text="Windows-a daxil olanda avtomatik başlat",AutoSize=true,ForeColor=Theme.Text};
    readonly Label notice=Theme.Label("",Theme.Small,Theme.Muted);
    internal SettingsWindow(Runtime runtime){
      this.runtime=runtime;Text="OXINVO · Ayarlar";BackColor=Theme.Back;ForeColor=Theme.Text;Font=Theme.Small;
      FormBorderStyle=FormBorderStyle.FixedDialog;StartPosition=FormStartPosition.CenterParent;ClientSize=new Size(480,350);MaximizeBox=false;MinimizeBox=false;
      var content=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,Padding=new Padding(18)};
      content.Controls.Add(Theme.Label("Telegram bağlantısı",Theme.Bold,Theme.Text));
      content.Controls.Add(Theme.Label("Yeni token · mövcud tokeni saxlamaq üçün boş burax",Theme.Small,Theme.Muted));
      content.Controls.Add(token);
      content.Controls.Add(Theme.Label("İcazəli Telegram ID-ləri · vergüllə ayır",Theme.Small,Theme.Muted));
      ids.Text=runtime.TelegramIds();content.Controls.Add(ids);
      var save=Theme.Button("Telegram ayarlarını saxla",Theme.Green);
      save.Click+=(s,e)=>Run(()=>{this.runtime.SaveTelegram(token.Text,ids.Text);token.Clear();},"Saxlandı. Dəyişiklik üçün RESTART et.");
      content.Controls.Add(save);
      launch.Checked=runtime.StartupEnabled();content.Controls.Add(launch);
      var startup=Theme.Button("Windows ayarını saxla",Theme.Panel);
      startup.Click+=(s,e)=>Run(()=>this.runtime.Startup(launch.Checked),"Windows başlanğıc ayarı saxlandı.");
      content.Controls.Add(startup);
      var web=Theme.Button("Skaner və sistem ayarları",Theme.Panel);
      web.Click+=(s,e)=>Run(()=>Runtime.Open(Runtime.LocalUrl+"/#settings"),"Lokal ayarlar açıldı.");
      content.Controls.Add(web);content.Controls.Add(notice);Controls.Add(content);
    }
    void Run(Action action,string success){try{action();notice.Text=success;notice.ForeColor=Theme.Green;}catch(Exception e){notice.Text=Runtime.Safe(e.Message);notice.ForeColor=Theme.Red;}}
  }
}
